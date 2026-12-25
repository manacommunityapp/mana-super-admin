/** Result of `GET /forensics/audit/verify`. */
export interface AuditVerification {
  totalLocalEvents: number;
  totalExternalAnchors: number;
  chainValid: boolean;
  signaturesValid: boolean;
  externalAnchorMatch: boolean;
  tailTruncationDetected: boolean;
  failureReason?: string | null;
}

/** `ok` is true only when every check passed on real events; null means the check did not run. */
export function auditVerdict(audit: AuditVerification | null): { ok: boolean; label: string; detail: string } {
  if (!audit) {
    return { ok: false, label: 'Not checked', detail: 'The audit log could not be verified. Try again.' };
  }
  const intact = audit.chainValid === true && audit.signaturesValid === true
    && audit.externalAnchorMatch === true && audit.tailTruncationDetected === false;
  if (!intact) {
    return { ok: false, label: 'Mismatch', detail: audit.failureReason || 'The audit log failed verification.' };
  }
  if (!audit.totalLocalEvents) {
    return { ok: false, label: 'No events', detail: 'This community has no audit events to verify.' };
  }
  if (!audit.totalExternalAnchors) {
    return { ok: false, label: 'Not anchored', detail: 'The log is consistent, but without an external anchor deleted recent events cannot be detected.' };
  }
  return { ok: true, label: 'Verified', detail: 'Hash chain, signatures and external anchors all match.' };
}
