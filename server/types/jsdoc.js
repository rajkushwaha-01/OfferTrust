// @ts-check
/**
 * @fileoverview Shared JSDoc typedefs for OfferTrust Mongoose models and API payloads.
 */

/**
 * @typedef {Object} UserProfile
 * @property {string} [collegeName]
 * @property {string} [branch]
 * @property {string} [rollNumber]
 * @property {number|null} [graduationYear]
 * @property {string} [department]
 * @property {string} [designation]
 * @property {string} [requestedCompanyName]
 */

/**
 * @typedef {Object} User
 * @property {string} [_id]
 * @property {string} name
 * @property {string} email
 * @property {boolean} emailVerified
 * @property {'candidate'|'hr'|'company_admin'|'placement_coordinator'|'platform_admin'} role
 * @property {string|null} [companyId]
 * @property {'pending'|'approved'|'rejected'|'not_applicable'} hrApprovalStatus
 * @property {UserProfile} [profile]
 * @property {boolean} isActive
 * @property {Date|string|null} [lastLoginAt]
 * @property {Date|string} [createdAt]
 * @property {Date|string} [updatedAt]
 */

/**
 * @typedef {Object} VerificationDocument
 * @property {string} [originalName]
 * @property {string} [storedName]
 * @property {string} [mimeType]
 * @property {number} [size]
 * @property {string} [sha256Hash]
 * @property {Date|string|null} [uploadedAt]
 */

/**
 * @typedef {Object} Company
 * @property {string} [_id]
 * @property {string} entityCode
 * @property {string} name
 * @property {string} officialDomain
 * @property {string} [website]
 * @property {string} [industry]
 * @property {string} [headquarters]
 * @property {string} [registrationNumber]
 * @property {string} adminId
 * @property {boolean} adminDomainAligned
 * @property {VerificationDocument} [verificationDocument]
 * @property {'pending'|'verified'|'rejected'} verificationStatus
 * @property {string} [decisionReason]
 * @property {string|null} [reviewedBy]
 * @property {Date|string|null} [reviewedAt]
 * @property {boolean} isBlacklisted
 * @property {string} [blacklistReason]
 * @property {string} [passportPublicKey]
 * @property {Date|string} [createdAt]
 * @property {Date|string} [updatedAt]
 */

/**
 * @typedef {Object} OfferStatusHistoryItem
 * @property {'Offered'|'Accepted'|'Declined'|'Withdrawn'|'Joined'|'Expired'} status
 * @property {string|null} [changedBy]
 * @property {string} [changedByRole]
 * @property {string} [reason]
 * @property {Date|string} [changedAt]
 */

/**
 * @typedef {Object} OfferDocument
 * @property {string} [originalName]
 * @property {string} [storedName]
 * @property {string} [mimeType]
 * @property {number} [size]
 * @property {string} [sha256Hash]
 * @property {Date|string|null} [generatedAt]
 */

/**
 * @typedef {Object} OfferPrivacy
 * @property {'private'|'restricted'|'verified_only'} visibility
 * @property {string[]} hiddenFields
 */

/**
 * @typedef {Object} Offer
 * @property {string} [_id]
 * @property {string} offerId
 * @property {'issued'|'uploaded'} source
 * @property {string|null} [companyId]
 * @property {string} companyName
 * @property {string} [officialDomain]
 * @property {string|null} [issuedBy]
 * @property {string} [issuerName]
 * @property {string} [issuerEmail]
 * @property {string|null} [candidateId]
 * @property {string} candidateEmail
 * @property {string} [candidateName]
 * @property {string} jobRole
 * @property {string} location
 * @property {'INR'|'USD'|'EUR'|'GBP'} currency
 * @property {number} ctc
 * @property {number} fixedSalary
 * @property {number} variableSalary
 * @property {Date|string} joiningDate
 * @property {Date|string} expiryDate
 * @property {Date|string} [issueDate]
 * @property {'Offered'|'Accepted'|'Declined'|'Withdrawn'|'Joined'|'Expired'} status
 * @property {OfferStatusHistoryItem[]} [statusHistory]
 * @property {'Verified'|'Pending Verification'|'Suspicious'|'Rejected'} verificationStatus
 * @property {OfferDocument} [document]
 * @property {string} [qrPayloadUrl]
 * @property {OfferPrivacy} [privacy]
 * @property {Date|string} [createdAt]
 * @property {Date|string} [updatedAt]
 */

/**
 * @typedef {Object} ExtractedOfferFields
 * @property {string} [companyName]
 * @property {string} [jobRole]
 * @property {number|null} [ctc]
 * @property {number|null} [fixedSalary]
 * @property {number|null} [variableSalary]
 * @property {string} [joiningDate]
 * @property {string} [location]
 * @property {string} [hrName]
 * @property {string} [hrEmail]
 * @property {string} [offerId]
 * @property {string} [signatory]
 * @property {boolean} [paymentOrDepositDemands]
 * @property {string} [paymentDemandDetails]
 */

/**
 * @typedef {Object} VerificationSignal
 * @property {string} code
 * @property {string} label
 * @property {'pass'|'warning'|'critical'} severity
 * @property {number} [points]
 * @property {string} detail
 */

/**
 * @typedef {Object} DuplicateReference
 * @property {string} matchType
 * @property {'info'|'warning'|'critical'} severity
 * @property {number} [similarityScore]
 * @property {string} message
 * @property {boolean} [redacted]
 * @property {Object} [reference]
 * @property {string} [reference.offerId]
 * @property {string} [reference.companyName]
 * @property {string} [reference.jobRole]
 */

/**
 * @typedef {Object} VerificationReport
 * @property {string} [_id]
 * @property {string} offerId
 * @property {string} offerObjectId
 * @property {string} uploadedBy
 * @property {string} fileHash
 * @property {string} [exactHashMatchOfferId]
 * @property {string} [matchedOfficialOfferId]
 * @property {string} [geminiModel]
 * @property {'success'|'retried_success'|'fallback_pending'|'not_configured'|'cache_hit'} geminiStatus
 * @property {ExtractedOfferFields} [extracted]
 * @property {number} fraudScore
 * @property {'Low'|'Medium'|'High'} riskLevel
 * @property {'Verified'|'Pending Verification'|'Suspicious'|'Rejected'} verificationStatus
 * @property {VerificationSignal[]} signals
 * @property {DuplicateReference[]} duplicates
 * @property {Date|string} [createdAt]
 * @property {Date|string} [updatedAt]
 */

/**
 * @typedef {Object} PassportPresentation
 * @property {string} [_id]
 * @property {string} presentationId
 * @property {string} offerId
 * @property {string|null} [candidateId]
 * @property {string} companyId
 * @property {string[]} disclosedClaimNames
 * @property {Date|string} expiresAt
 * @property {Date|string|null} [revokedAt]
 * @property {Record<string, unknown>} [payload]
 * @property {Date|string} [createdAt]
 * @property {Date|string} [updatedAt]
 */

/**
 * @typedef {Object} IssueOfferInput
 * @property {string} candidateEmail
 * @property {string} [candidateName]
 * @property {string} jobRole
 * @property {string} location
 * @property {'INR'|'USD'|'EUR'|'GBP'} [currency]
 * @property {number} ctc
 * @property {number} fixedSalary
 * @property {number} variableSalary
 * @property {string|Date} joiningDate
 * @property {string|Date} expiryDate
 */

/**
 * @typedef {Object} PublicVerifyResult
 * @property {string} offerId
 * @property {string} companyName
 * @property {string} status
 * @property {string} verificationStatus
 * @property {Date|string} issueDate
 * @property {boolean} verified
 */

module.exports = {};
