// The default identifies untagged v53 reports, including old editor requests.
// Never use an unrecognised selector as a filename or a fallback to v53.
import checker from './checker.json' with {type:'json'};

export const supportedKernels = ['53','54','55','57','58','59','60','61','62','63','64','65'];
export function checkerVersion(kernel) {
  if (!supportedKernels.includes(kernel)) return null;
  const version = checker.kernels[kernel];
  return /^[0-9a-f]{64}$/.test(version) ? version : null;
}

export function reportKernel(report) {
  return report && Object.hasOwn(report, 'kernel') ? report.kernel : '53';
}

export function currentChecker(report) {
  const expected = checkerVersion(reportKernel(report));
  return expected !== null && report?.version === expected;
}
