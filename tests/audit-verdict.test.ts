import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditVerdict, type AuditVerification } from '../src/lib/auditVerdict.ts';

const good: AuditVerification = {
  totalLocalEvents: 12, totalExternalAnchors: 1, chainValid: true, signaturesValid: true,
  externalAnchorMatch: true, tailTruncationDetected: false,
};

test('only a full pass on real events is verified', () => {
  assert.equal(auditVerdict(good).ok, true);
  assert.equal(auditVerdict({ ...good, totalLocalEvents: 0 }).label, 'No events');
  assert.equal(auditVerdict({ ...good, totalExternalAnchors: 0 }).label, 'Not anchored');
});

test('any failed check is a mismatch and shows the reason', () => {
  for (const bad of [{ chainValid: false }, { signaturesValid: false }, { externalAnchorMatch: false }, { tailTruncationDetected: true }]) {
    const verdict = auditVerdict({ ...good, ...bad, failureReason: 'hash mismatch at seq 4' });
    assert.deepEqual([verdict.ok, verdict.label, verdict.detail], [false, 'Mismatch', 'hash mismatch at seq 4']);
  }
});

test('a failed request or unknown response is never verified', () => {
  assert.equal(auditVerdict(null).ok, false);
  assert.equal(auditVerdict({} as AuditVerification).ok, false);
});
