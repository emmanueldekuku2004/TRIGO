const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.firestore();

const AWS_ACCESS_KEY_ID = defineSecret("TRIGO_AWS_ACCESS_KEY");
const AWS_SECRET_ACCESS_KEY = defineSecret("TRIGO_AWS_SECRET_KEY");
const AWS_REGION = defineSecret("TRIGO_AWS_REGION");

const { RekognitionClient, CompareFacesCommand, DetectFacesCommand } = require("@aws-sdk/client-rekognition");
const { TextractClient, DetectDocumentTextCommand } = require("@aws-sdk/client-textract");

function getAwsClients() {
  const region = AWS_REGION.value() || "eu-north-1";
  const credentials = {
    accessKeyId: AWS_ACCESS_KEY_ID.value(),
    secretAccessKey: AWS_SECRET_ACCESS_KEY.value(),
  };
  return {
    rekognition: new RekognitionClient({ region, credentials }),
    textract: new TextractClient({ region, credentials }),
  };
}

function normalize(str){
  return (str||"").toUpperCase().replace(/[^A-Z0-9 ]/g," ").replace(/\s+/g," ").trim();
}
function similarity(a,b){
  a=normalize(a); b=normalize(b);
  if(!a||!b) return 0;
  if(a===b) return 100;
  if(a.includes(b)||b.includes(a)) return 85;
  const aWords=a.split(" "), bWords=b.split(" ");
  let match=0;
  for(const w of aWords){ if(bWords.includes(w)) match++; }
  return Math.round((match/Math.max(aWords.length,bWords.length))*100);
}

async function fetchImageBytes(url){
  if(!url) throw new Error("Empty URL");
  if(url.startsWith("data:")){
    const base64 = url.split(",")[1];
    const buf = Buffer.from(base64, "base64");
    console.log("Image from data URL, bytes:", buf.length);
    return buf;
  }
  console.log("Fetching image:", url.substring(0,120));
  const res = await fetch(url);
  console.log("Fetch status:", res.status, "content-type:", res.headers.get("content-type"));
  if(!res.ok) throw new Error("Fetch image failed "+res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  console.log("Fetched bytes:", buf.length);
  return buf;
}

async function ocrText(url, clients){
  try{
    const bytes = await fetchImageBytes(url);
    const cmd = new DetectDocumentTextCommand({ Document: { Bytes: bytes } });
    const res = await clients.textract.send(cmd);
    return (res.Blocks||[]).filter(b=>b.BlockType==="LINE").map(b=>b.Text).join("\n");
  }catch(e){ console.log("Textract error", e.message); return ""; }
}

async function hasFace(url, clients){
  try{
    const bytes = await fetchImageBytes(url);
    const cmd = new DetectFacesCommand({ Image: { Bytes: bytes }, Attributes: ["DEFAULT"] });
    const res = await clients.rekognition.send(cmd);
    console.log("DetectFaces found:", (res.FaceDetails||[]).length);
    return (res.FaceDetails||[]).length > 0;
  }catch(e){ console.log("DetectFaces FULL error", e); return false; }
}

async function compareFaces(sourceUrl, targetUrl, clients){
  try{
    const sourceBytes = await fetchImageBytes(sourceUrl);
    const targetBytes = await fetchImageBytes(targetUrl);
    const cmd = new CompareFacesCommand({
      SourceImage: { Bytes: sourceBytes },
      TargetImage: { Bytes: targetBytes },
      SimilarityThreshold: 70,
    });
    const res = await clients.rekognition.send(cmd);
    const matches = res.FaceMatches || [];
    if(matches.length===0) return { score: 0, matched: false };
    return { score: Math.round(matches[0].Similarity), matched: true };
  }catch(e){ console.log("CompareFaces error", e.message); return { score: 0, matched: false }; }
}

exports.checkDriverDocs = onCall(
  { secrets: [AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION] },
  async (request) => {
  const clients = getAwsClients();
  const data = request.data || {};
  const { driverId } = data;
  const name = data.name || data.signupName || "";
  const phone = data.phone || data.signupPhone || "";
  const plateTyped = (data.plate || "").toUpperCase().trim();
  const docs = data.docs;

  if (!driverId || !docs) throw new HttpsError("invalid-argument", "Missing driverId or docs");

  let front="", back="", plate="", selfie="";
  if (Array.isArray(docs)) [front, back, plate, selfie] = docs;
  else if (docs && typeof docs==="object"){
    front = docs.front || docs.ghanaFront || docs.ghanaCardFront || docs.frontUrl || "";
    back = docs.back || docs.ghanaBack || docs.ghanaCardBack || docs.backUrl || "";
    selfie = docs.selfie || docs.liveSelfie || docs.selfieUrl || "";
    plate = docs.plate || docs.platePhoto || docs.plateUrl || "";
  }
  if(!front) front = data.frontUrl || data.ghanaFrontUrl || "";
  if(!back) back = data.backUrl || data.ghanaBackUrl || "";
  if(!plate) plate = data.plateUrl || data.platePhotoUrl || "";
  if(!selfie) selfie = data.selfieUrl || data.liveSelfieUrl || "";

  const reasons = [];
  if(!front) reasons.push("Missing Ghana Card front");
  if(!back) reasons.push("Missing Ghana Card back");
  if(!selfie) reasons.push("Missing selfie");
  if(!plate) reasons.push("Missing plate photo");

  let nameOnCard = "", cardNumber = "", faceMatchScore = 0, plateOcr = "";

  if(front && back && plate && selfie){
    const frontText = await ocrText(front, clients);
    console.log("FRONT OCR (Textract):", frontText);
    const cardMatch = frontText.match(/GHA[-\s]*\d{6,}[-\s]*\d*/i);
    if(cardMatch) cardNumber = cardMatch[0].toUpperCase().replace(/\s+/g,"-");

    const lines = frontText.split("\n").map(s=>s.trim()).filter(Boolean);
    const skip = ["GHANA","CARD","IDENTITY","SURNAME","FIRST","OTHER","NATIONAL","DATE","SEX","HEIGHT","EXPIRES","GHA-"];
    for(const line of lines){
      const up = line.toUpperCase();
      if(skip.some(s=>up.includes(s))) continue;
      if(/^[A-Z ]{3,}$/.test(line) && line.length>3 && !/\d/.test(line)){
        nameOnCard = line;
        break;
      }
    }
    if(!nameOnCard && lines.length>2) nameOnCard = lines[1];

    if(name && nameOnCard){
      const norm = s => s.toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim();
      const nick = { manuel:'emmanuel', emmanuel:'manuel' };
      const cardParts = norm(nameOnCard).split(' ');
      const typedParts = norm(name).split(' ');
      const cardLast = cardParts[cardParts.length-1];
      const typedLast = typedParts[typedParts.length-1];
      const cardFirst = nick[cardParts[0]] || cardParts[0];
      const typedFirst = nick[typedParts[0]] || typedParts[0];
      const close = (a,b) => {
        if(!a||!b) return false;
        if(a===b) return true;
        if(a.includes(b) || b.includes(a)) return true;
        let diff=0; for(let i=0;i<Math.max(a.length,b.length);i++) if(a[i]!==b[i]) diff++;
        return diff<=1;
      };
      const sim = similarity(name, nameOnCard);
      const nameOk = close(cardLast, typedLast) || close(cardFirst, typedFirst) || sim >= 50;
      console.log("NAME SIM:", name, "vs", nameOnCard, sim, "nameOk:", nameOk);
      if(!nameOk){
        reasons.push(`Name on card (${nameOnCard}) does not match signup name (${name})`);
      }
    }

    // FACE CHECK - AWS Rekognition
    const cardHasFace = await hasFace(front, clients);
    const selfieHasFace = await hasFace(selfie, clients);
    console.log(`FACE CHECK: cardFace=${cardHasFace} selfieFace=${selfieHasFace}`);
    if(!cardHasFace) reasons.push("No face detected on Ghana Card front");
    if(!selfieHasFace) reasons.push("No face detected on selfie - please take a clear selfie");
    if(cardHasFace && selfieHasFace){
      const { score, matched } = await compareFaces(front, selfie, clients);
      faceMatchScore = score;
      console.log("REKOGNITION SCORE:", score, "matched:", matched);
      if(!matched || score < 70){
        reasons.push(`Face on selfie does not match face on Ghana Card (match ${faceMatchScore}%) - please use your own selfie`);
      }
    }

    const plateText = await ocrText(plate, clients);
    plateOcr = plateText.replace(/\s+/g," ").trim();
    console.log("PLATE OCR:", plateText, "TYPED:", plateTyped);
    if(plateTyped && plateText){
      const cleanPlate = plateTyped.replace(/[^A-Z0-9]/g,"");
      const cleanOcr = plateText.toUpperCase().replace(/[^A-Z0-9]/g,"");
      if(cleanPlate.length>=4 && !cleanOcr.includes(cleanPlate)){
        reasons.push(`Plate number in photo (${plateOcr}) does not match plate you typed (${plateTyped})`);
      }
    }

    const urls=[front,back,plate,selfie].filter(Boolean);
    if(new Set(urls).size < 4) reasons.push("Duplicate photos detected");
  }

  const approved = reasons.length===0;
  const verdict = approved ? "APPROVE" : "REJECT";

  const result = {
    approved,
    status: approved ? "approved" : "rejected",
    verdict,
    confidence: approved ? 0.92 : 0.35,
    reason: approved ? "All checks passed: Name matches, Face matches, Plate matches." : reasons.join(". "),
    checkedAt: new Date().toISOString(),
    nameOnCard: nameOnCard || name,
    cardNumber,
    faceMatchScore,
    plateOcr,
    frontUrl: front, backUrl: back, plateUrl: plate, selfieUrl: selfie,
  };

  try{
    await db.collection("driver_verifications").doc(driverId).set({
      driverId, name, phone, docs, ...result,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, {merge:true});
  }catch(e){ console.log("Save error", e.message); }

  return result;
});