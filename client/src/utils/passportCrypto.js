const encoder = new TextEncoder();

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function sortCommitments(commitments) {
  return [...commitments].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
}

function signaturePayload(offerId, expiresAt, commitments, presentationId) {
  const payload = {
    offerId: String(offerId),
    expiresAt: new Date(expiresAt).toISOString(),
  };
  if (presentationId !== undefined) {
    payload.presentationId = String(presentationId);
  }
  payload.commitments = sortCommitments(commitments).map(({ name, commitment }) => ({
    name,
    commitment,
  }));
  return JSON.stringify(payload);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

async function verifySignature(
  key,
  offerId,
  expiresAt,
  commitments,
  signature,
  presentationId
) {
  return crypto.subtle.verify(
    { name: 'Ed25519' },
    key,
    decodeBase64Url(signature),
    encoder.encode(signaturePayload(offerId, expiresAt, commitments, presentationId))
  );
}

export async function verifyPassportPresentation(presentation, publicKey, now = Date.now()) {
  try {
    if (!presentation || !Array.isArray(presentation.commitments)) {
      return { valid: false, reason: 'Presentation format is invalid' };
    }
    if (typeof presentation.presentationId !== 'string' || !presentation.presentationId) {
      return { valid: false, reason: 'Presentation ID is missing' };
    }
    const presentationExpiry = Date.parse(presentation.expiresAt);
    if (!Number.isFinite(presentationExpiry) || presentationExpiry <= now) {
      return { valid: false, reason: 'Presentation expired' };
    }
    const passportExpiry = Date.parse(presentation.passportExpiresAt);
    if (!Number.isFinite(passportExpiry) || passportExpiry <= now) {
      return { valid: false, reason: 'Offer passport expired' };
    }
    const key = await crypto.subtle.importKey(
      'raw',
      decodeBase64Url(publicKey),
      { name: 'Ed25519' },
      false,
      ['verify']
    );
    const passportSignatureValid = await verifySignature(
      key,
      presentation.offerId,
      presentation.passportExpiresAt,
      presentation.commitments,
      presentation.passportSignature
    );
    if (!passportSignatureValid) {
      return { valid: false, reason: 'Company passport signature is invalid' };
    }
    const presentationSignatureValid = await verifySignature(
      key,
      presentation.offerId,
      presentation.expiresAt,
      presentation.commitments,
      presentation.signature,
      presentation.presentationId
    );
    if (!presentationSignatureValid) {
      return { valid: false, reason: 'Presentation signature is invalid' };
    }

    const commitments = new Map(
      presentation.commitments.map(({ name, commitment }) => [name, commitment])
    );
    const disclosedNames = new Set();
    for (const claim of presentation.disclosedClaims || []) {
      if (
        !claim ||
        typeof claim.name !== 'string' ||
        typeof claim.salt !== 'string' ||
        disclosedNames.has(claim.name) ||
        !commitments.has(claim.name)
      ) {
        return { valid: false, reason: 'Disclosed claim is invalid' };
      }
      disclosedNames.add(claim.name);
      const commitment = await sha256Hex(`${claim.salt}${claim.name}${String(claim.value)}`);
      if (commitment !== commitments.get(claim.name)) {
        return {
          valid: false,
          reason: `Claim "${claim.name}" does not match its commitment`,
        };
      }
    }
    if (disclosedNames.size === 0) {
      return { valid: false, reason: 'Presentation contains no disclosed claims' };
    }
    return { valid: true, reason: '' };
  } catch (error) {
    return {
      valid: false,
      reason: error?.name === 'NotSupportedError'
        ? 'This browser does not support Ed25519 verification'
        : 'Presentation could not be verified',
    };
  }
}
