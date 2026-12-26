// Reconstruct optional attribution from this public file alone. The API
// verifies the original source digest before applying any cover correction.
// An explicit empty index differs from an edition predating individual credit.
async function readOrigins({raw,report,missing,recoverProofOrigins,sameBodyAs}) {
  if (!completeOriginReport(report)) return {};
  const headers=fileHeaders(raw);
  if (headers.boolean) return {};
  if (sameBodyAs!==undefined) {
    const body=source=>source.slice(fileHeaders(source).offset).replace(/\r\n?/g,'\n');
    if (recoverProofOrigins || body(raw)!==body(sameBodyAs)) return {};
  }
  const read=key=>headers[key]===null ? null : parseHeader(headers[key]);
  const manuscript={body:raw.slice(headers.offset).replace(/\r\n?/g,'\n'),
    displays:read('displays'), proofs:read('proofs'), imports:await unpack(read('imports'))};
  if (recoverProofOrigins===true) {
    const adaStrategies={};
    const adaProofs=generatedProofStamps(manuscript,report,null,null,adaStrategies);
    return {adaProofs,adaStrategies};
  }
  // For an indexed edition a saved log never grants additional credit.
  return {adaStrategies:proofStrategies(manuscript,report,missing)};
}

self.onmessage=async ({data})=>{
  try { self.postMessage(await readOrigins(data)); }
  catch { self.postMessage({}); } // Malformed optional metadata leaves the edition readable.
};
