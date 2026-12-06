/** Operator-controlled evidence label. Disposable-fork rehearsals explicitly select fork; never substitute fixtures. */
export function evidenceMode():'live'|'fork'{return process.env.CAELIVREN_EVIDENCE_MODE==='fork'?'fork':'live';}
