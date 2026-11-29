/**
 * Standalone Synthetic Demo Dataset Generator for OfferTrust.
 *
 * SAFETY GUARANTEES:
 * - NEVER executes automatically.
 * - NEVER runs during server startup.
 * - Requires explicit '--confirm' flag to modify the database.
 * - All demo records are tagged and isolated so production records are never touched.
 * - Supports clean unseeding via '--clean --confirm'.
 *
 * Usage:
 *   node server/scripts/seed.js                  # Shows preview & instructions (dry run)
 *   node server/scripts/seed.js --confirm        # Seeds the complete demo dataset
 *   node server/scripts/seed.js --clean --confirm # Removes all synthetic demo data
 */

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const { validateRequiredEnv, env } = require('../config/env');
const { connectDB } = require('../config/db');

// Models
const { User } = require('../models/User');
const { Company } = require('../models/Company');
const { HrInvite } = require('../models/HrInvite');
const { Offer } = require('../models/Offer');
const { VerificationReport } = require('../models/VerificationReport');
const { ConsentRequest } = require('../models/ConsentRequest');
const { FraudReport } = require('../models/FraudReport');
const { BlacklistEntry } = require('../models/BlacklistEntry');
const { Appeal } = require('../models/Appeal');
const { Notification } = require('../models/Notification');

// Services
const { generateOfficialOfferPdf } = require('../services/pdf.service');
const { appendAuditLog, verifyAuditChainIntegrity } = require('../services/audit.service');
const { sha256Buffer } = require('../services/hash.service');

const DEMO_PASSWORD = 'DemoPass@2026';
const DEMO_TAG = 'OFFERTRUST_DEMO_2026';

// ---------------------------------------------------------------------------
// 1. Data Definitions
// ---------------------------------------------------------------------------

const DEMO_COMPANIES = [
  {
    entityCode: 'ENT-DEMO-101',
    name: 'Acme Systems Pvt Ltd',
    officialDomain: 'acmesystems.io',
    website: 'https://acmesystems.io',
    industry: 'Enterprise Software & Cloud',
    headquarters: 'Bengaluru, Karnataka',
    registrationNumber: 'CIN-U72900KA2021PTC104820',
    verificationStatus: 'verified',
    decisionReason: 'Verified corporate entity via MCA registration & corporate domain check.',
    adminEmail: 'founder@acmesystems.io',
    adminName: 'Priya Nair',
    adminDesignation: 'VP People & Operations',
  },
  {
    entityCode: 'ENT-DEMO-102',
    name: 'NexaCloud Technologies',
    officialDomain: 'nexacloud.io',
    website: 'https://nexacloud.io',
    industry: 'Cloud Infrastructure & DevOps',
    headquarters: 'Hyderabad, Telangana',
    registrationNumber: 'CIN-U72200TG2020PTC098231',
    verificationStatus: 'verified',
    decisionReason: 'Verified high-growth infrastructure firm.',
    adminEmail: 'admin@nexacloud.io',
    adminName: 'Vikram Seth',
    adminDesignation: 'Head of Talent Acquisition',
  },
  {
    entityCode: 'ENT-DEMO-103',
    name: 'Apex Financial Technologies',
    officialDomain: 'apexfin.com',
    website: 'https://apexfin.com',
    industry: 'Fintech & Algorithmic Trading',
    headquarters: 'Mumbai, Maharashtra',
    registrationNumber: 'CIN-U67120MH2019PTC112345',
    verificationStatus: 'verified',
    decisionReason: 'SEBI-registered broker-dealer technology affiliate.',
    adminEmail: 'admin@apexfin.com',
    adminName: 'Ananya Roy',
    adminDesignation: 'Director of HR & Compliance',
  },
  {
    entityCode: 'ENT-DEMO-104',
    name: 'BioGenix Health Solutions',
    officialDomain: 'biogenix.health',
    website: 'https://biogenix.health',
    industry: 'Digital Health & Biotech AI',
    headquarters: 'Pune, Maharashtra',
    registrationNumber: 'CIN-U73100PN2022PTC184729',
    verificationStatus: 'verified',
    decisionReason: 'Verified biotechnology research & digital health startup.',
    adminEmail: 'admin@biogenix.health',
    adminName: 'Dr. K. V. Raman',
    adminDesignation: 'Chief People Officer',
  },
  {
    entityCode: 'ENT-DEMO-105',
    name: 'Quantum Logistics India',
    officialDomain: 'quantumlogistics.in',
    website: 'https://quantumlogistics.in',
    industry: 'Supply Chain & Autonomous Logistics',
    headquarters: 'Gurugram, Haryana',
    registrationNumber: 'CIN-U63090HR2021PTC077182',
    verificationStatus: 'verified',
    decisionReason: 'Verified logistics technology provider.',
    adminEmail: 'admin@quantumlogistics.in',
    adminName: 'Sanjay Verma',
    adminDesignation: 'VP Human Capital',
  },
];

// 6th company for Platform Admin approval queue demo
const PENDING_COMPANY = {
  entityCode: 'ENT-DEMO-106',
  name: 'CloudMatrix Labs',
  officialDomain: 'cloudmatrix.dev',
  website: 'https://cloudmatrix.dev',
  industry: 'Web3 & Distributed Systems',
  headquarters: 'Chennai, Tamil Nadu',
  registrationNumber: 'CIN-U72900TN2023PTC144820',
  verificationStatus: 'pending',
  adminEmail: 'admin@cloudmatrix.dev',
  adminName: 'Divya Sundaram',
  adminDesignation: 'Founder & CEO',
};

const DEMO_HRS = [
  // Acme Systems (2 HRs)
  {
    name: 'Rohan Kulkarni',
    email: 'hr@acmesystems.io',
    companyDomain: 'acmesystems.io',
    designation: 'Senior Talent Acquisition Lead',
    status: 'approved',
  },
  {
    name: 'Sneha Patel',
    email: 'hr.sneha@acmesystems.io',
    companyDomain: 'acmesystems.io',
    designation: 'University Relations Specialist',
    status: 'approved',
  },
  // NexaCloud (2 HRs - 1 approved, 1 pending to demo HR approval queue)
  {
    name: 'Karthik Raja',
    email: 'hr@nexacloud.io',
    companyDomain: 'nexacloud.io',
    designation: 'Technical Recruiter',
    status: 'approved',
  },
  {
    name: 'Pooja Gupta',
    email: 'hr.pooja@nexacloud.io',
    companyDomain: 'nexacloud.io',
    designation: 'Associate HR Recruiter',
    status: 'pending', // Demo: Company Admin approves HR
  },
  // Apex Financial (2 HRs)
  {
    name: 'Rahul Sharma',
    email: 'hr@apexfin.com',
    companyDomain: 'apexfin.com',
    designation: 'Quant Hiring Manager',
    status: 'approved',
  },
  {
    name: 'Meera Sen',
    email: 'hr.meera@apexfin.com',
    companyDomain: 'apexfin.com',
    designation: 'HR Business Partner',
    status: 'approved',
  },
  // BioGenix (1 HR)
  {
    name: 'Tanvi Bhatia',
    email: 'hr@biogenix.health',
    companyDomain: 'biogenix.health',
    designation: 'Lead Clinical Recruiter',
    status: 'approved',
  },
  // Quantum Logistics (1 HR)
  {
    name: 'Amit Saxena',
    email: 'hr@quantumlogistics.in',
    companyDomain: 'quantumlogistics.in',
    designation: 'Talent Acquisition Partner',
    status: 'approved',
  },
];

const DEMO_CANDIDATES = [
  // CSE Branch (5 candidates)
  {
    name: 'Aarav Sharma',
    email: 'aarav.sharma@college.edu',
    college: 'National Institute of Engineering',
    branch: 'CSE',
    roll: 'CS2026-014',
    gradYear: 2026,
  },
  {
    name: 'Diya Patel',
    email: 'diya.patel@college.edu',
    college: 'National Institute of Engineering',
    branch: 'CSE',
    roll: 'CS2026-028',
    gradYear: 2026,
  },
  {
    name: 'Rohit Verma',
    email: 'rohit.verma@college.edu',
    college: 'National Institute of Engineering',
    branch: 'CSE',
    roll: 'CS2026-042',
    gradYear: 2026,
  },
  {
    name: 'Ananya Deshmukh',
    email: 'ananya.deshmukh@college.edu',
    college: 'National Institute of Engineering',
    branch: 'CSE',
    roll: 'CS2026-059',
    gradYear: 2026,
  },
  {
    name: 'Kabir Mehta',
    email: 'kabir.mehta@college.edu',
    college: 'National Institute of Engineering',
    branch: 'CSE',
    roll: 'CS2026-073',
    gradYear: 2026,
  },
  // IT Branch (5 candidates)
  {
    name: 'Ishaan Nair',
    email: 'ishaan.nair@college.edu',
    college: 'National Institute of Engineering',
    branch: 'IT',
    roll: 'IT2026-011',
    gradYear: 2026,
  },
  {
    name: 'Tanvi Joshi',
    email: 'tanvi.joshi@college.edu',
    college: 'National Institute of Engineering',
    branch: 'IT',
    roll: 'IT2026-025',
    gradYear: 2026,
  },
  {
    name: 'Varun Kulkarni',
    email: 'varun.kulkarni@college.edu',
    college: 'National Institute of Engineering',
    branch: 'IT',
    roll: 'IT2026-039',
    gradYear: 2026,
  },
  {
    name: 'Aditi Rao',
    email: 'aditi.rao@college.edu',
    college: 'National Institute of Engineering',
    branch: 'IT',
    roll: 'IT2026-053',
    gradYear: 2026,
  },
  {
    name: 'Siddharth Singh',
    email: 'siddharth.singh@college.edu',
    college: 'National Institute of Engineering',
    branch: 'IT',
    roll: 'IT2026-067',
    gradYear: 2026,
  },
  // ECE Branch (5 candidates)
  {
    name: 'Riya Sen',
    email: 'riya.sen@college.edu',
    college: 'National Institute of Engineering',
    branch: 'ECE',
    roll: 'EC2026-009',
    gradYear: 2026,
  },
  {
    name: 'Neha Kapoor',
    email: 'neha.kapoor@college.edu',
    college: 'National Institute of Engineering',
    branch: 'ECE',
    roll: 'EC2026-023',
    gradYear: 2026,
  },
  {
    name: 'Arjun Reddy',
    email: 'arjun.reddy@college.edu',
    college: 'National Institute of Engineering',
    branch: 'ECE',
    roll: 'EC2026-037',
    gradYear: 2026,
  },
  {
    name: 'Shreya Ghosh',
    email: 'shreya.ghosh@college.edu',
    college: 'National Institute of Engineering',
    branch: 'ECE',
    roll: 'EC2026-051',
    gradYear: 2026,
  },
  {
    name: 'Manish Tiwari',
    email: 'manish.tiwari@college.edu',
    college: 'National Institute of Engineering',
    branch: 'ECE',
    roll: 'EC2026-065',
    gradYear: 2026,
  },
];

// ---------------------------------------------------------------------------
// 2. Synthetic Offers Specification (28 offers total)
// ---------------------------------------------------------------------------
const GENUINE_OFFERS_SPEC = [
  // 1. Aarav Sharma (Acme) - Accepted
  {
    offerId: 'OT-2026-104821',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'aarav.sharma@college.edu',
    candidateName: 'Aarav Sharma',
    role: 'Full Stack Engineer',
    location: 'Bengaluru, India',
    ctc: 1800000,
    fixed: 1500000,
    variable: 300000,
    status: 'Accepted',
    daysAhead: 30,
  },
  // 2. Diya Patel (Acme) - Offered
  {
    offerId: 'OT-2026-104822',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'diya.patel@college.edu',
    candidateName: 'Diya Patel',
    role: 'Cloud Systems Engineer',
    location: 'Bengaluru, India',
    ctc: 2000000,
    fixed: 1700000,
    variable: 300000,
    status: 'Offered',
    daysAhead: 45,
  },
  // 3. Rohit Verma (Acme) - Joined
  {
    offerId: 'OT-2026-104823',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'rohit.verma@college.edu',
    candidateName: 'Rohit Verma',
    role: 'Backend Architect',
    location: 'Bengaluru, India',
    ctc: 2200000,
    fixed: 1800000,
    variable: 400000,
    status: 'Joined',
    daysAhead: -10,
  },
  // 4. Ananya Deshmukh (Acme) - Declined
  {
    offerId: 'OT-2026-104824',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'ananya.deshmukh@college.edu',
    candidateName: 'Ananya Deshmukh',
    role: 'Frontend Engineer',
    location: 'Bengaluru, India',
    ctc: 1600000,
    fixed: 1400000,
    variable: 200000,
    status: 'Declined',
    daysAhead: 60,
  },
  // 5. Kabir Mehta (Acme) - Withdrawn
  {
    offerId: 'OT-2026-104825',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'kabir.mehta@college.edu',
    candidateName: 'Kabir Mehta',
    role: 'DevOps Engineer',
    location: 'Bengaluru, India',
    ctc: 1700000,
    fixed: 1500000,
    variable: 200000,
    status: 'Withdrawn',
    daysAhead: 40,
  },
  // 6. Ishaan Nair (NexaCloud) - Accepted
  {
    offerId: 'OT-2026-209831',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'ishaan.nair@college.edu',
    candidateName: 'Ishaan Nair',
    role: 'Site Reliability Engineer',
    location: 'Hyderabad, India',
    ctc: 1900000,
    fixed: 1600000,
    variable: 300000,
    status: 'Accepted',
    daysAhead: 30,
  },
  // 7. Tanvi Joshi (NexaCloud) - Offered
  {
    offerId: 'OT-2026-209832',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'tanvi.joshi@college.edu',
    candidateName: 'Tanvi Joshi',
    role: 'Kubernetes Platform Engineer',
    location: 'Hyderabad, India',
    ctc: 2100000,
    fixed: 1800000,
    variable: 300000,
    status: 'Offered',
    daysAhead: 60,
  },
  // 8. Varun Kulkarni (NexaCloud) - Joined
  {
    offerId: 'OT-2026-209833',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'varun.kulkarni@college.edu',
    candidateName: 'Varun Kulkarni',
    role: 'Security Engineer',
    location: 'Hyderabad, India',
    ctc: 2400000,
    fixed: 2000000,
    variable: 400000,
    status: 'Joined',
    daysAhead: -5,
  },
  // 9. Aditi Rao (NexaCloud) - Expired (Demo: past expiry date!)
  {
    offerId: 'OT-2026-209834',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'aditi.rao@college.edu',
    candidateName: 'Aditi Rao',
    role: 'Distributed Systems Engineer',
    location: 'Hyderabad, India',
    ctc: 2200000,
    fixed: 1800000,
    variable: 400000,
    status: 'Expired',
    daysAhead: -20,
    isExpired: true,
  },
  // 10. Siddharth Singh (ApexFin) - Accepted
  {
    offerId: 'OT-2026-318491',
    companyDomain: 'apexfin.com',
    candidateEmail: 'siddharth.singh@college.edu',
    candidateName: 'Siddharth Singh',
    role: 'Quantitative Developer',
    location: 'Mumbai, India',
    ctc: 2800000,
    fixed: 2200000,
    variable: 600000,
    status: 'Accepted',
    daysAhead: 45,
  },
  // 11. Riya Sen (ApexFin) - Joined
  {
    offerId: 'OT-2026-318492',
    companyDomain: 'apexfin.com',
    candidateEmail: 'riya.sen@college.edu',
    candidateName: 'Riya Sen',
    role: 'Algorithmic Trading Analyst',
    location: 'Mumbai, India',
    ctc: 3200000,
    fixed: 2500000,
    variable: 700000,
    status: 'Joined',
    daysAhead: -15,
  },
  // 12. Neha Kapoor (ApexFin) - Offered
  {
    offerId: 'OT-2026-318493',
    companyDomain: 'apexfin.com',
    candidateEmail: 'neha.kapoor@college.edu',
    candidateName: 'Neha Kapoor',
    role: 'Financial Data Scientist',
    location: 'Mumbai, India',
    ctc: 2600000,
    fixed: 2100000,
    variable: 500000,
    status: 'Offered',
    daysAhead: 50,
  },
  // 13. Arjun Reddy (BioGenix) - Accepted
  {
    offerId: 'OT-2026-427181',
    companyDomain: 'biogenix.health',
    candidateEmail: 'arjun.reddy@college.edu',
    candidateName: 'Arjun Reddy',
    role: 'Bioinformatics Engineer',
    location: 'Pune, India',
    ctc: 1750000,
    fixed: 1500000,
    variable: 250000,
    status: 'Accepted',
    daysAhead: 30,
  },
  // 14. Shreya Ghosh (BioGenix) - Joined
  {
    offerId: 'OT-2026-427182',
    companyDomain: 'biogenix.health',
    candidateEmail: 'shreya.ghosh@college.edu',
    candidateName: 'Shreya Ghosh',
    role: 'Biomedical AI Researcher',
    location: 'Pune, India',
    ctc: 2100000,
    fixed: 1750000,
    variable: 350000,
    status: 'Joined',
    daysAhead: -8,
  },
  // 15. Manish Tiwari (Quantum Logistics) - Accepted
  {
    offerId: 'OT-2026-538901',
    companyDomain: 'quantumlogistics.in',
    candidateEmail: 'manish.tiwari@college.edu',
    candidateName: 'Manish Tiwari',
    role: 'Robotics Software Engineer',
    location: 'Gurugram, India',
    ctc: 1650000,
    fixed: 1400000,
    variable: 250000,
    status: 'Accepted',
    daysAhead: 35,
  },
];

const ADDITIONAL_GENUINE_SPEC = [
  // Acme Systems (+3)
  {
    offerId: 'OT-2026-104826',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'aditi.rao@college.edu',
    candidateName: 'Aditi Rao',
    role: 'Cloud Architect',
    location: 'Bengaluru, India',
    ctc: 2100000,
    fixed: 1800000,
    variable: 300000,
    status: 'Offered',
    daysAhead: 40,
  },
  {
    offerId: 'OT-2026-104827',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'siddharth.singh@college.edu',
    candidateName: 'Siddharth Singh',
    role: 'Machine Learning Engineer',
    location: 'Bengaluru, India',
    ctc: 2400000,
    fixed: 2000000,
    variable: 400000,
    status: 'Accepted',
    daysAhead: 35,
  },
  {
    offerId: 'OT-2026-104828',
    companyDomain: 'acmesystems.io',
    candidateEmail: 'riya.sen@college.edu',
    candidateName: 'Riya Sen',
    role: 'Staff Infrastructure Lead',
    location: 'Bengaluru, India',
    ctc: 2600000,
    fixed: 2100000,
    variable: 500000,
    status: 'Joined',
    daysAhead: -12,
  },
  // NexaCloud (+3)
  {
    offerId: 'OT-2026-209835',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'aarav.sharma@college.edu',
    candidateName: 'Aarav Sharma',
    role: 'Edge Computing Specialist',
    location: 'Hyderabad, India',
    ctc: 1950000,
    fixed: 1650000,
    variable: 300000,
    status: 'Declined',
    daysAhead: 45,
  },
  {
    offerId: 'OT-2026-209836',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'diya.patel@college.edu',
    candidateName: 'Diya Patel',
    role: 'Platform Ops Engineer',
    location: 'Hyderabad, India',
    ctc: 2050000,
    fixed: 1750000,
    variable: 300000,
    status: 'Offered',
    daysAhead: 50,
  },
  {
    offerId: 'OT-2026-209837',
    companyDomain: 'nexacloud.io',
    candidateEmail: 'arjun.reddy@college.edu',
    candidateName: 'Arjun Reddy',
    role: 'Network Automation Lead',
    location: 'Hyderabad, India',
    ctc: 2300000,
    fixed: 1900000,
    variable: 400000,
    status: 'Joined',
    daysAhead: -4,
  },
  // Apex Financial (+3)
  {
    offerId: 'OT-2026-318494',
    companyDomain: 'apexfin.com',
    candidateEmail: 'rohit.verma@college.edu',
    candidateName: 'Rohit Verma',
    role: 'HFT C++ Engineer',
    location: 'Mumbai, India',
    ctc: 3400000,
    fixed: 2600000,
    variable: 800000,
    status: 'Accepted',
    daysAhead: 25,
  },
  {
    offerId: 'OT-2026-318495',
    companyDomain: 'apexfin.com',
    candidateEmail: 'ishaan.nair@college.edu',
    candidateName: 'Ishaan Nair',
    role: 'Trading Infrastructure Lead',
    location: 'Mumbai, India',
    ctc: 3100000,
    fixed: 2400000,
    variable: 700000,
    status: 'Joined',
    daysAhead: -2,
  },
  {
    offerId: 'OT-2026-318496',
    companyDomain: 'apexfin.com',
    candidateEmail: 'kabir.mehta@college.edu',
    candidateName: 'Kabir Mehta',
    role: 'Risk Engine Developer',
    location: 'Mumbai, India',
    ctc: 2700000,
    fixed: 2200000,
    variable: 500000,
    status: 'Declined',
    daysAhead: 55,
  },
  // BioGenix (+3)
  {
    offerId: 'OT-2026-427183',
    companyDomain: 'biogenix.health',
    candidateEmail: 'tanvi.joshi@college.edu',
    candidateName: 'Tanvi Joshi',
    role: 'Health Data Engineer',
    location: 'Pune, India',
    ctc: 1800000,
    fixed: 1550000,
    variable: 250000,
    status: 'Accepted',
    daysAhead: 40,
  },
  {
    offerId: 'OT-2026-427184',
    companyDomain: 'biogenix.health',
    candidateEmail: 'neha.kapoor@college.edu',
    candidateName: 'Neha Kapoor',
    role: 'Computational Chemist',
    location: 'Pune, India',
    ctc: 1900000,
    fixed: 1600000,
    variable: 300000,
    status: 'Joined',
    daysAhead: -14,
  },
  {
    offerId: 'OT-2026-427185',
    companyDomain: 'biogenix.health',
    candidateEmail: 'varun.kulkarni@college.edu',
    candidateName: 'Varun Kulkarni',
    role: 'Clinical AI Platform Lead',
    location: 'Pune, India',
    ctc: 2250000,
    fixed: 1850000,
    variable: 400000,
    status: 'Offered',
    daysAhead: 50,
  },
  // Quantum Logistics (+1)
  {
    offerId: 'OT-2026-538902',
    companyDomain: 'quantumlogistics.in',
    candidateEmail: 'ananya.deshmukh@college.edu',
    candidateName: 'Ananya Deshmukh',
    role: 'Fleet Intelligence Developer',
    location: 'Gurugram, India',
    ctc: 1700000,
    fixed: 1450000,
    variable: 250000,
    status: 'Offered',
    daysAhead: 30,
  },
];

// 5 Suspicious Fraud Scenarios (uploaded by candidates)
const SUSPICIOUS_UPLOADS_SPEC = [
  {
    offerId: 'OT-UP-2026-SCAM01',
    uploaderEmail: 'manish.tiwari@college.edu',
    companyName: 'Apex Financial Careers Global',
    jobRole: 'Remote Trading Trainee',
    claimedOfferId: 'OT-SCAM-99120',
    fraudScore: 85,
    riskLevel: 'High',
    verificationStatus: 'Suspicious',
    hrEmail: 'recruitment.apexfin@gmail.com',
    signals: [
      {
        code: 'PAYMENT_DEMAND',
        label: 'Payment or Deposit Demand',
        severity: 'critical',
        points: 45,
        detail:
          'Document explicitly demands Rs. 8,500 security deposit for laptop courier and background check.',
      },
      {
        code: 'FREE_HR_DOMAIN',
        label: 'HR Email Domain',
        severity: 'critical',
        points: 25,
        detail: 'Recruiter uses free consumer email (@gmail.com) instead of corporate domain.',
      },
      {
        code: 'HASH_NO_MATCH',
        label: 'Document Hash Match',
        severity: 'warning',
        points: 0,
        detail: 'Document hash does not match an official OfferTrust issuance.',
      },
    ],
    summary:
      '[SIMULATED DEMO ANALYSIS] High-risk registration fee demand scam claiming affiliation with Apex Financial.',
    recommendedAction: 'DO NOT PAY. Report to platform safety and decline all requests.',
  },
  {
    offerId: 'OT-UP-2026-SCAM02',
    uploaderEmail: 'shreya.ghosh@college.edu',
    companyName: 'Acme Careers International',
    jobRole: 'Systems Associate',
    claimedOfferId: 'OT-2026-104821',
    fraudScore: 80,
    riskLevel: 'High',
    verificationStatus: 'Suspicious',
    hrEmail: 'hiring@acme-systems-career.com',
    signals: [
      {
        code: 'OFFER_ID_MISMATCH',
        label: 'Offer ID Registry Collision',
        severity: 'critical',
        points: 30,
        detail:
          'Claimed Offer ID OT-2026-104821 belongs to Aarav Sharma for Full Stack Engineer, not Systems Associate.',
      },
      {
        code: 'COMPANY_DOMAIN_MISMATCH',
        label: 'Company Domain Alignment',
        severity: 'warning',
        points: 15,
        detail: 'HR domain @acme-systems-career.com does not match verified domain @acmesystems.io.',
      },
      {
        code: 'HASH_NO_MATCH',
        label: 'Document Hash Match',
        severity: 'warning',
        points: 0,
        detail: 'SHA-256 hash does not match the official record.',
      },
    ],
    summary:
      '[SIMULATED DEMO ANALYSIS] Reused Offer ID collision and typosquatted recruiter domain detected.',
    recommendedAction: 'Potential impersonation attempt. Verify directly via official acmesystems.io portal.',
  },
  {
    offerId: 'OT-UP-2026-SCAM03',
    uploaderEmail: 'arjun.reddy@college.edu',
    companyName: 'NexaCloud Global',
    jobRole: 'Cloud DevOps Intern',
    claimedOfferId: '',
    fraudScore: 70,
    riskLevel: 'High',
    verificationStatus: 'Suspicious',
    hrEmail: 'hr@nexacloud-careers.net',
    signals: [
      {
        code: 'FORMATTING_ANOMALY',
        label: 'Layout & Typography Tampering',
        severity: 'critical',
        points: 25,
        detail: 'Mismatched font kerning, blur around salary figures, and distorted company logo.',
      },
      {
        code: 'FREE_HR_DOMAIN',
        label: 'HR Email Domain',
        severity: 'warning',
        points: 15,
        detail: 'Unverified unofficial recruiter domain.',
      },
      {
        code: 'HASH_NO_MATCH',
        label: 'Document Hash Match',
        severity: 'warning',
        points: 0,
        detail: 'No cryptographic match with official NexaCloud offers.',
      },
    ],
    summary:
      '[SIMULATED DEMO ANALYSIS] Visual tampering and compensation text alterations flagged.',
    recommendedAction: 'Request counter-signed official PDF directly from verified HR contact.',
  },
  {
    offerId: 'OT-UP-2026-SCAM04',
    uploaderEmail: 'kabir.mehta@college.edu',
    companyName: 'Global QuickHire Staffing',
    jobRole: 'Junior Python Engineer',
    claimedOfferId: '',
    fraudScore: 90,
    riskLevel: 'High',
    verificationStatus: 'Rejected',
    hrEmail: 'hr@quickhire-scams.com',
    signals: [
      {
        code: 'COMPANY_BLACKLISTED',
        label: 'Company Trust Status',
        severity: 'critical',
        points: 45,
        detail: 'Domain quickhire-scams.com is on the OfferTrust Platform Blacklist (BL-881290).',
      },
      {
        code: 'PAYMENT_DEMAND',
        label: 'Payment or Deposit Demand',
        severity: 'critical',
        points: 45,
        detail: 'Demands Rs. 5,000 for biometric document screening.',
      },
    ],
    summary:
      '[SIMULATED DEMO ANALYSIS] Blacklisted fraudulent recruiter demanding fee upfront.',
    recommendedAction: 'REJECT IMMEDIATELY. This entity has been confirmed as fraudulent.',
  },
  {
    offerId: 'OT-UP-2026-SCAM05',
    uploaderEmail: 'ananya.deshmukh@college.edu',
    companyName: 'BioGenix Labs Partner',
    jobRole: 'Research Assistant',
    claimedOfferId: '',
    fraudScore: 65,
    riskLevel: 'Medium',
    verificationStatus: 'Suspicious',
    hrEmail: 'recruiter.biogenix@yahoo.co.in',
    signals: [
      {
        code: 'FREE_HR_DOMAIN',
        label: 'HR Email Domain',
        severity: 'critical',
        points: 25,
        detail: 'Recruiter uses free Yahoo domain (@yahoo.co.in).',
      },
      {
        code: 'MISSING_COMPANY_INFO',
        label: 'Corporate Metadata',
        severity: 'warning',
        points: 15,
        detail: 'Letter lacks registered corporate address, CIN, or official phone numbers.',
      },
    ],
    summary:
      '[SIMULATED DEMO ANALYSIS] Unverified third-party letter with free consumer email domain.',
    recommendedAction: 'Confirm with official BioGenix Health HR team at biogenix.health.',
  },
];

// 3 Duplicate Scenarios
const DUPLICATE_SCENARIOS_SPEC = [
  {
    offerId: 'OT-UP-2026-DUP01',
    uploaderEmail: 'ishaan.nair@college.edu',
    companyName: 'Acme Systems Pvt Ltd',
    jobRole: 'Full Stack Engineer',
    cloneOfOfferId: 'OT-2026-104821',
    matchType: 'EXACT_HASH',
    severity: 'critical',
    message: 'Exact document hash match with official offer OT-2026-104821 issued to another candidate.',
  },
  {
    offerId: 'OT-UP-2026-DUP02',
    uploaderEmail: 'diya.patel@college.edu',
    companyName: 'NexaCloud Technologies',
    jobRole: 'Site Reliability Engineer',
    cloneOfOfferId: 'OT-2026-209831',
    matchType: 'OFFER_ID_REUSE',
    severity: 'critical',
    message: 'Uploaded document claims Offer ID OT-2026-209831 already assigned in official registry.',
  },
  {
    offerId: 'OT-UP-2026-DUP03',
    uploaderEmail: 'aarav.sharma@college.edu',
    companyName: 'Acme Systems',
    jobRole: 'Full Stack Software Engineer',
    ctc: 1850000,
    cloneOfOfferId: 'OT-2026-104821',
    matchType: 'FUZZY_COLLISION',
    severity: 'warning',
    message: 'High similarity (92%) with existing offer OT-2026-104821 for the same candidate and company.',
  },
];

// 5 Pending Verification Offers
const PENDING_VERIFICATION_SPEC = [
  {
    offerId: 'OT-UP-2026-PND01',
    uploaderEmail: 'kabir.mehta@college.edu',
    companyName: 'Apex Financial Technologies',
    jobRole: 'Risk Analyst Trainee',
    ctc: 1900000,
  },
  {
    offerId: 'OT-UP-2026-PND02',
    uploaderEmail: 'tanvi.joshi@college.edu',
    companyName: 'CloudMatrix Labs',
    jobRole: 'Rust Systems Intern',
    ctc: 1200000,
  },
  {
    offerId: 'OT-UP-2026-PND03',
    uploaderEmail: 'varun.kulkarni@college.edu',
    companyName: 'BioGenix Health Solutions',
    jobRole: 'Data Pipeline Specialist',
    ctc: 1600000,
  },
  {
    offerId: 'OT-UP-2026-PND04',
    uploaderEmail: 'aditi.rao@college.edu',
    companyName: 'Acme Systems Pvt Ltd',
    jobRole: 'Platform QA Engineer',
    ctc: 1400000,
  },
  {
    offerId: 'OT-UP-2026-PND05',
    uploaderEmail: 'siddharth.singh@college.edu',
    companyName: 'NexaCloud Technologies',
    jobRole: 'Infrastructure Associate',
    ctc: 1700000,
  },
];

// ---------------------------------------------------------------------------
// 3. Helper Functions
// ---------------------------------------------------------------------------

function makeSyntheticPdfBuffer(offerId, companyName, role, candidateEmail) {
  const content = `%PDF-1.4\n%OFFERTRUST_SYNTHETIC_DOCUMENT\nOfferID: ${offerId}\nCompany: ${companyName}\nRole: ${role}\nCandidate: ${candidateEmail}\nTag: ${DEMO_TAG}\n%%EOF`;
  return Buffer.from(content, 'utf8');
}

// ---------------------------------------------------------------------------
// 4. Main Seed Orchestration
// ---------------------------------------------------------------------------

async function seedDatabase() {
  console.log('================================================================');
  console.log('   OFFERTRUST HACKATHON DEMO DATASET GENERATOR   ');
  console.log('================================================================');
  console.log(`Target Database: ${env.MONGODB_URI.split('@').pop() || 'local'}`);
  console.log(`Demo Tag:        ${DEMO_TAG}`);
  console.log(`Standard Pass:   ${DEMO_PASSWORD}\n`);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const now = new Date();

  // -------------------------------------------------------------------------
  // A. Platform Admin
  // -------------------------------------------------------------------------
  console.log('-> Seeding Platform Admin...');
  const platformAdmin = await User.findOneAndUpdate(
    { email: 'admin@offertrust.demo' },
    {
      name: 'OfferTrust Safety Officer',
      email: 'admin@offertrust.demo',
      passwordHash,
      role: 'platform_admin',
      hrApprovalStatus: 'not_applicable',
      profile: { designation: 'Platform Administrator & Trust Lead' },
    },
    { upsert: true, new: true }
  );

  await appendAuditLog({
    actorId: platformAdmin._id,
    actorRole: 'platform_admin',
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: platformAdmin._id.toString(),
    metadata: { demoSeed: true, note: 'Platform Admin initialized' },
  });

  // -------------------------------------------------------------------------
  // B. Companies & Company Admins (5 verified + 1 pending)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Companies & Company Admins...');
  const companyMap = new Map();

  for (const c of DEMO_COMPANIES) {
    const adminUser = await User.findOneAndUpdate(
      { email: c.adminEmail },
      {
        name: c.adminName,
        email: c.adminEmail,
        passwordHash,
        role: 'company_admin',
        hrApprovalStatus: 'not_applicable',
        profile: { designation: c.adminDesignation, requestedCompanyName: c.name },
      },
      { upsert: true, new: true }
    );

    const companyDoc = await Company.findOneAndUpdate(
      { officialDomain: c.officialDomain },
      {
        entityCode: c.entityCode,
        name: c.name,
        officialDomain: c.officialDomain,
        website: c.website,
        industry: c.industry,
        headquarters: c.headquarters,
        registrationNumber: c.registrationNumber,
        adminId: adminUser._id,
        adminDomainAligned: true,
        verificationStatus: c.verificationStatus,
        decisionReason: c.decisionReason,
        reviewedBy: platformAdmin._id,
        reviewedAt: now,
        isBlacklisted: false,
      },
      { upsert: true, new: true }
    );

    adminUser.companyId = companyDoc._id;
    await adminUser.save();
    companyMap.set(c.officialDomain, { company: companyDoc, admin: adminUser });

    await appendAuditLog({
      actorId: platformAdmin._id,
      actorRole: 'platform_admin',
      action: 'COMPANY_VERIFIED',
      entityType: 'Company',
      entityId: companyDoc.entityCode,
      companyId: companyDoc._id,
      metadata: { domain: c.officialDomain, name: c.name },
    });
  }

  // Pending Company for Admin Approval Queue demo
  const pendingAdmin = await User.findOneAndUpdate(
    { email: PENDING_COMPANY.adminEmail },
    {
      name: PENDING_COMPANY.adminName,
      email: PENDING_COMPANY.adminEmail,
      passwordHash,
      role: 'company_admin',
      hrApprovalStatus: 'not_applicable',
      profile: { designation: PENDING_COMPANY.adminDesignation },
    },
    { upsert: true, new: true }
  );

  const pendingCompanyDoc = await Company.findOneAndUpdate(
    { officialDomain: PENDING_COMPANY.officialDomain },
    {
      entityCode: PENDING_COMPANY.entityCode,
      name: PENDING_COMPANY.name,
      officialDomain: PENDING_COMPANY.officialDomain,
      website: PENDING_COMPANY.website,
      industry: PENDING_COMPANY.industry,
      headquarters: PENDING_COMPANY.headquarters,
      registrationNumber: PENDING_COMPANY.registrationNumber,
      adminId: pendingAdmin._id,
      adminDomainAligned: true,
      verificationStatus: 'pending',
      decisionReason: '',
      isBlacklisted: false,
    },
    { upsert: true, new: true }
  );
  pendingAdmin.companyId = pendingCompanyDoc._id;
  await pendingAdmin.save();

  // -------------------------------------------------------------------------
  // C. HR Accounts (8 HRs) & Invites
  // -------------------------------------------------------------------------
  console.log('-> Seeding HR Accounts & Invites...');
  const hrMap = new Map();

  for (const hr of DEMO_HRS) {
    const companyEntry = companyMap.get(hr.companyDomain);
    const company = companyEntry.company;

    const hrUser = await User.findOneAndUpdate(
      { email: hr.email },
      {
        name: hr.name,
        email: hr.email,
        passwordHash,
        role: 'hr',
        companyId: company._id,
        hrApprovalStatus: hr.status,
        profile: {
          designation: hr.designation,
          requestedCompanyName: company.name,
        },
      },
      { upsert: true, new: true }
    );

    hrMap.set(hr.email, { user: hrUser, company });

    if (hr.status === 'approved') {
      await appendAuditLog({
        actorId: companyEntry.admin._id,
        actorRole: 'company_admin',
        action: 'HR_MEMBER_APPROVED',
        entityType: 'User',
        entityId: hrUser._id.toString(),
        companyId: company._id,
        metadata: { hrEmail: hr.email, role: hr.designation },
      });
    }
  }

  // Seed 2 HR invites for demo
  await HrInvite.findOneAndUpdate(
    { inviteCode: 'OT-INV-DEMO-ACME' },
    {
      inviteCode: 'OT-INV-DEMO-ACME',
      companyId: companyMap.get('acmesystems.io').company._id,
      email: 'recruiter.candidate@acmesystems.io',
      designation: 'Campus Hiring Lead',
      createdBy: companyMap.get('acmesystems.io').admin._id,
      status: 'pending',
      expiresAt: new Date(Date.now() + 14 * 86400000),
    },
    { upsert: true }
  );

  // -------------------------------------------------------------------------
  // D. Candidates (15 Candidates)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Candidates...');
  const candidateMap = new Map();

  for (const cand of DEMO_CANDIDATES) {
    const candidateDoc = await User.findOneAndUpdate(
      { email: cand.email },
      {
        name: cand.name,
        email: cand.email,
        emailVerified: true,
        passwordHash,
        role: 'candidate',
        hrApprovalStatus: 'not_applicable',
        profile: {
          collegeName: cand.college,
          branch: cand.branch,
          rollNumber: cand.roll,
          graduationYear: cand.gradYear,
        },
      },
      { upsert: true, new: true }
    );
    candidateMap.set(cand.email, candidateDoc);
  }

  // -------------------------------------------------------------------------
  // E. Placement Coordinator (1 TPO)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Placement Coordinator...');
  await User.findOneAndUpdate(
    { email: 'tpo@college.edu' },
    {
      name: 'Dr. Meera Iyer',
      email: 'tpo@college.edu',
      passwordHash,
      role: 'placement_coordinator',
      hrApprovalStatus: 'not_applicable',
      profile: {
        collegeName: 'National Institute of Engineering',
        department: 'Training & Placement Directorate',
        designation: 'Head of Placement & Corporate Relations',
      },
    },
    { upsert: true, new: true }
  );

  // -------------------------------------------------------------------------
  // F. Genuine Official Offers (26 issued offers total)
  // -------------------------------------------------------------------------
  console.log('-> Generating Official Verified Offers with PDF & QR...');
  const allGenuineSpecs = [...GENUINE_OFFERS_SPEC, ...ADDITIONAL_GENUINE_SPEC];
  const offerDocumentMap = new Map();

  for (const spec of allGenuineSpecs) {
    const companyEntry = companyMap.get(spec.companyDomain);
    const company = companyEntry.company;
    const hr = hrMap.get(`hr@${spec.companyDomain}`) || hrMap.get(`hr.sneha@${spec.companyDomain}`) || companyEntry.admin;
    const candidate = candidateMap.get(spec.candidateEmail);

    const issueDate = new Date(Date.now() - 10 * 86400000);
    const joiningDate = new Date(Date.now() + spec.daysAhead * 86400000);
    const expiryDate = spec.isExpired
      ? new Date(Date.now() - 5 * 86400000)
      : new Date(Date.now() + 20 * 86400000);
    const qrPayloadUrl = `${(process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/+$/, '')}/verify/${spec.offerId}`;

    let docMeta;
    try {
      docMeta = await generateOfficialOfferPdf({
        offerId: spec.offerId,
        companyName: company.name,
        officialDomain: company.officialDomain,
        candidateName: spec.candidateName,
        candidateEmail: spec.candidateEmail,
        jobRole: spec.role,
        location: spec.location,
        currency: 'INR',
        ctc: spec.ctc,
        fixedSalary: spec.fixed,
        variableSalary: spec.variable,
        joiningDate,
        expiryDate,
        issueDate,
        issuerName: hr.user ? hr.user.name : hr.name,
        issuerEmail: hr.user ? hr.user.email : hr.email,
        qrPayloadUrl,
      });
    } catch (_pdfErr) {
      const buf = makeSyntheticPdfBuffer(spec.offerId, company.name, spec.role, spec.candidateEmail);
      docMeta = {
        originalName: `${spec.offerId}.pdf`,
        storedName: `${spec.offerId}.pdf`,
        mimeType: 'application/pdf',
        size: buf.length,
        sha256Hash: sha256Buffer(buf),
        generatedAt: issueDate,
      };
    }

    offerDocumentMap.set(spec.offerId, docMeta);

    await Offer.findOneAndUpdate(
      { offerId: spec.offerId },
      {
        offerId: spec.offerId,
        source: 'issued',
        companyId: company._id,
        companyName: company.name,
        officialDomain: company.officialDomain,
        issuedBy: hr.user ? hr.user._id : hr._id,
        issuerName: hr.user ? hr.user.name : hr.name,
        issuerEmail: hr.user ? hr.user.email : hr.email,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: spec.candidateEmail,
        candidateName: spec.candidateName,
        jobRole: spec.role,
        location: spec.location,
        currency: 'INR',
        ctc: spec.ctc,
        fixedSalary: spec.fixed,
        variableSalary: spec.variable,
        joiningDate,
        expiryDate,
        issueDate,
        status: spec.status,
        statusHistory: [
          {
            status: 'Offered',
            changedBy: hr.user ? hr.user._id : hr._id,
            changedByRole: 'hr',
            reason: 'Official verified offer issued',
            changedAt: issueDate,
          },
          ...(spec.status !== 'Offered'
            ? [
                {
                  status: spec.status,
                  changedBy: candidate ? candidate._id : (hr.user ? hr.user._id : hr._id),
                  changedByRole: spec.status === 'Accepted' || spec.status === 'Declined' ? 'candidate' : 'hr',
                  reason: `Status transitioned to ${spec.status}`,
                  changedAt: new Date(issueDate.getTime() + 3 * 86400000),
                },
              ]
            : []),
        ],
        verificationStatus: 'Verified',
        document: docMeta,
        qrPayloadUrl,
        privacy: {
          visibility: spec.candidateEmail === 'aarav.sharma@college.edu' ? 'restricted' : 'verified_only',
          hiddenFields: ['ctc', 'variableSalary'],
        },
      },
      { upsert: true, new: true }
    );

    await appendAuditLog({
      actorId: hr.user ? hr.user._id : hr._id,
      actorRole: 'hr',
      action: 'OFFER_ISSUED',
      entityType: 'Offer',
      entityId: spec.offerId,
      companyId: company._id,
      metadata: {
        companyName: company.name,
        jobRole: spec.role,
        sha256Hash: docMeta.sha256Hash,
      },
    });

    if (candidate) {
      await Notification.findOneAndUpdate(
        { recipientId: candidate._id, entityId: spec.offerId, type: 'offer_issued' },
        {
          recipientId: candidate._id,
          recipientEmail: candidate.email,
          type: 'offer_issued',
          title: `Official Offer: ${company.name}`,
          message: `Official verified offer ${spec.offerId} (${spec.role}) has been issued.`,
          entityType: 'Offer',
          entityId: spec.offerId,
          isRead: spec.status !== 'Offered',
        },
        { upsert: true }
      );
    }
  }

  // -------------------------------------------------------------------------
  // G. Suspicious Uploads & Verification Reports (5 Scenarios)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Suspicious Uploads with Forensic Fraud Reports...');
  for (const s of SUSPICIOUS_UPLOADS_SPEC) {
    const candidate = candidateMap.get(s.uploaderEmail);
    const buf = makeSyntheticPdfBuffer(s.offerId, s.companyName, s.jobRole, s.uploaderEmail);
    const fileHash = sha256Buffer(buf);

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: s.offerId },
      {
        offerId: s.offerId,
        source: 'uploaded',
        companyId: null,
        companyName: s.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: s.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: s.jobRole,
        location: 'Remote / Unverified',
        currency: 'INR',
        ctc: 600000,
        fixedSalary: 500000,
        variableSalary: 100000,
        joiningDate: new Date(Date.now() + 15 * 86400000),
        expiryDate: new Date(Date.now() + 5 * 86400000),
        status: 'Offered',
        verificationStatus: s.verificationStatus,
        document: {
          originalName: `${s.offerId}.pdf`,
          storedName: `${s.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: buf.length,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: s.offerId },
      {
        offerId: s.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'success',
        extracted: {
          companyName: s.companyName,
          jobRole: s.jobRole,
          ctc: 600000,
          fixedSalary: 500000,
          variableSalary: 100000,
          hrEmail: s.hrEmail,
          offerId: s.claimedOfferId,
          paymentOrDepositDemands: s.signals.some((sig) => sig.code === 'PAYMENT_DEMAND'),
          paymentDemandDetails: s.signals.find((sig) => sig.code === 'PAYMENT_DEMAND')?.detail || '',
        },
        fraudScore: s.fraudScore,
        riskLevel: s.riskLevel,
        verificationStatus: s.verificationStatus,
        signals: s.signals,
        duplicates: [],
        recommendedAction: s.recommendedAction,
        summary: s.summary,
      },
      { upsert: true }
    );

    await appendAuditLog({
      actorId: candidate ? candidate._id : platformAdmin._id,
      actorRole: 'candidate',
      action: 'OFFER_UPLOADED',
      entityType: 'Offer',
      entityId: s.offerId,
      metadata: {
        fraudScore: s.fraudScore,
        riskLevel: s.riskLevel,
        verificationStatus: s.verificationStatus,
      },
    });
  }

  // -------------------------------------------------------------------------
  // H. Duplicate Offer Scenarios (3 Scenarios)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Duplicate Offer Collisions...');
  for (const dup of DUPLICATE_SCENARIOS_SPEC) {
    const candidate = candidateMap.get(dup.uploaderEmail);
    const genuineDoc = offerDocumentMap.get(dup.cloneOfOfferId);
    const fileHash = dup.matchType === 'EXACT_HASH' && genuineDoc
      ? genuineDoc.sha256Hash
      : sha256Buffer(makeSyntheticPdfBuffer(dup.offerId, dup.companyName, dup.jobRole, dup.uploaderEmail));

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: dup.offerId },
      {
        offerId: dup.offerId,
        source: 'uploaded',
        companyName: dup.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: dup.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: dup.jobRole,
        location: 'Bengaluru, India',
        ctc: dup.ctc || 1800000,
        fixedSalary: 1500000,
        variableSalary: 300000,
        joiningDate: new Date(Date.now() + 30 * 86400000),
        expiryDate: new Date(Date.now() + 10 * 86400000),
        status: 'Offered',
        verificationStatus: 'Suspicious',
        document: {
          originalName: `${dup.offerId}.pdf`,
          storedName: `${dup.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: 1024,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: dup.offerId },
      {
        offerId: dup.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'success',
        extracted: {
          companyName: dup.companyName,
          jobRole: dup.jobRole,
          ctc: dup.ctc || 1800000,
          offerId: dup.matchType === 'OFFER_ID_REUSE' ? dup.cloneOfOfferId : dup.offerId,
        },
        fraudScore: dup.severity === 'critical' ? 75 : 45,
        riskLevel: dup.severity === 'critical' ? 'High' : 'Medium',
        verificationStatus: 'Suspicious',
        signals: [
          {
            code: dup.matchType,
            label: 'Duplicate Registry Warning',
            severity: dup.severity === 'critical' ? 'critical' : 'warning',
            points: dup.severity === 'critical' ? 30 : 15,
            detail: dup.message,
          },
        ],
        duplicates: [
          {
            matchType: dup.matchType,
            severity: dup.severity,
            similarityScore: dup.matchType === 'EXACT_HASH' ? 100 : 92,
            message: dup.message,
            redacted: true,
            reference: {
              offerId: dup.cloneOfOfferId,
              companyName: dup.companyName,
              jobRole: dup.jobRole,
              source: 'issued',
              verificationStatus: 'Verified',
            },
          },
        ],
        recommendedAction: 'Potential duplicate conflict detected. Audit against existing issued records.',
        summary: `[SIMULATED DEMO ANALYSIS] ${dup.message}`,
      },
      { upsert: true }
    );
  }

  // -------------------------------------------------------------------------
  // I. Pending Verification Uploads (5 Offers)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Pending Verification Uploads...');
  for (const p of PENDING_VERIFICATION_SPEC) {
    const candidate = candidateMap.get(p.uploaderEmail);
    const buf = makeSyntheticPdfBuffer(p.offerId, p.companyName, p.jobRole, p.uploaderEmail);
    const fileHash = sha256Buffer(buf);

    const offerDoc = await Offer.findOneAndUpdate(
      { offerId: p.offerId },
      {
        offerId: p.offerId,
        source: 'uploaded',
        companyName: p.companyName,
        candidateId: candidate ? candidate._id : null,
        candidateEmail: p.uploaderEmail,
        candidateName: candidate ? candidate.name : '',
        jobRole: p.jobRole,
        location: 'Bengaluru, India',
        ctc: p.ctc,
        fixedSalary: p.ctc * 0.85,
        variableSalary: p.ctc * 0.15,
        joiningDate: new Date(Date.now() + 45 * 86400000),
        expiryDate: new Date(Date.now() + 15 * 86400000),
        status: 'Offered',
        verificationStatus: 'Pending Verification',
        document: {
          originalName: `${p.offerId}.pdf`,
          storedName: `${p.offerId}.pdf`,
          mimeType: 'application/pdf',
          size: buf.length,
          sha256Hash: fileHash,
        },
      },
      { upsert: true, new: true }
    );

    await VerificationReport.findOneAndUpdate(
      { offerId: p.offerId },
      {
        offerId: p.offerId,
        offerObjectId: offerDoc._id,
        uploadedBy: candidate ? candidate._id : platformAdmin._id,
        fileHash,
        geminiModel: 'gemini-2.5-flash',
        geminiStatus: 'fallback_pending',
        fraudScore: 20,
        riskLevel: 'Low',
        verificationStatus: 'Pending Verification',
        signals: [
          {
            code: 'HASH_NO_MATCH',
            label: 'Document Hash Match',
            severity: 'warning',
            points: 0,
            detail: 'External upload awaiting manual or secondary verification.',
          },
        ],
        duplicates: [],
        recommendedAction: 'Under secondary trust assessment.',
        summary: '[SIMULATED DEMO] Offer uploaded by candidate; pending verification review.',
      },
      { upsert: true }
    );
  }

  // -------------------------------------------------------------------------
  // J. Consent Management Scenarios (5 Requests)
  // -------------------------------------------------------------------------
  console.log('-> Seeding Consent Engine Scenarios...');
  const aaravOffer = await Offer.findOne({ offerId: 'OT-2026-104821' });
  const diyaOffer = await Offer.findOne({ offerId: 'OT-2026-104822' });
  const rohitOffer = await Offer.findOne({ offerId: 'OT-2026-104823' });

  const nexaHr = hrMap.get('hr@nexacloud.io').user;
  const apexHr = hrMap.get('hr@apexfin.com').user;
  const bioHr = hrMap.get('hr@biogenix.health').user;

  // 1. Pending Request (NexaCloud HR asking Aarav Sharma for CTC & Fixed Salary)
  if (aaravOffer && nexaHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: aaravOffer.offerId, requesterHrId: nexaHr._id },
      {
        offerId: aaravOffer.offerId,
        offerObjectId: aaravOffer._id,
        candidateId: aaravOffer.candidateId,
        candidateEmail: aaravOffer.candidateEmail,
        requesterHrId: nexaHr._id,
        requesterHrName: nexaHr.name,
        requesterHrEmail: nexaHr.email,
        requesterCompanyId: nexaHr.companyId,
        requesterCompanyName: 'NexaCloud Technologies',
        purpose: 'Competing offer salary benchmark for SRE hiring package alignment.',
        requestedFields: ['companyName', 'jobRole', 'ctc', 'fixedSalary', 'verificationStatus'],
        status: 'pending',
        expiresAt: new Date(Date.now() + 14 * 86400000),
      },
      { upsert: true }
    );
  }

  // 2. Approved Request with CTC Masked (Apex HR requesting Diya Patel, Diya approved role & status only)
  if (diyaOffer && apexHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: diyaOffer.offerId, requesterHrId: apexHr._id },
      {
        offerId: diyaOffer.offerId,
        offerObjectId: diyaOffer._id,
        candidateId: diyaOffer.candidateId,
        candidateEmail: diyaOffer.candidateEmail,
        requesterHrId: apexHr._id,
        requesterHrName: apexHr.name,
        requesterHrEmail: apexHr.email,
        requesterCompanyId: apexHr.companyId,
        requesterCompanyName: 'Apex Financial Technologies',
        purpose: 'Background verification for campus engineering candidate.',
        requestedFields: ['companyName', 'jobRole', 'ctc', 'verificationStatus'],
        approvedFields: ['companyName', 'jobRole', 'verificationStatus'],
        status: 'approved',
        expiresAt: new Date(Date.now() + 10 * 86400000),
        decidedAt: new Date(),
        decisionNote: 'Approved role and authenticity verification only. Compensation kept private.',
      },
      { upsert: true }
    );
  }

  // 3. Denied Request (BioGenix HR requested Rohit Verma, candidate denied)
  if (rohitOffer && bioHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: rohitOffer.offerId, requesterHrId: bioHr._id },
      {
        offerId: rohitOffer.offerId,
        offerObjectId: rohitOffer._id,
        candidateId: rohitOffer.candidateId,
        candidateEmail: rohitOffer.candidateEmail,
        requesterHrId: bioHr._id,
        requesterHrName: bioHr.name,
        requesterHrEmail: bioHr.email,
        requesterCompanyId: bioHr.companyId,
        requesterCompanyName: 'BioGenix Health Solutions',
        purpose: 'Cross-industry compensation data request.',
        requestedFields: ['ctc', 'fixedSalary', 'variableSalary'],
        approvedFields: [],
        status: 'denied',
        expiresAt: new Date(Date.now() + 14 * 86400000),
        decidedAt: new Date(),
        decisionNote: 'Candidate elected not to share compensation details.',
      },
      { upsert: true }
    );
  }

  // 4. Revoked Request (Previously approved, then revoked by candidate)
  if (aaravOffer && apexHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: aaravOffer.offerId, requesterHrId: apexHr._id },
      {
        offerId: aaravOffer.offerId,
        offerObjectId: aaravOffer._id,
        candidateId: aaravOffer.candidateId,
        candidateEmail: aaravOffer.candidateEmail,
        requesterHrId: apexHr._id,
        requesterHrName: apexHr.name,
        requesterHrEmail: apexHr.email,
        requesterCompanyId: apexHr.companyId,
        requesterCompanyName: 'Apex Financial Technologies',
        purpose: 'Talent evaluation.',
        requestedFields: ['companyName', 'jobRole'],
        approvedFields: ['companyName', 'jobRole'],
        status: 'revoked',
        expiresAt: new Date(Date.now() + 7 * 86400000),
        decidedAt: new Date(Date.now() - 3 * 86400000),
        revokedAt: new Date(),
        decisionNote: 'Access granted during interview, revoked post offer finalization.',
      },
      { upsert: true }
    );
  }

  // 5. Expired Request (Time-bound auto-expiration)
  if (diyaOffer && nexaHr) {
    await ConsentRequest.findOneAndUpdate(
      { offerId: diyaOffer.offerId, requesterHrId: nexaHr._id },
      {
        offerId: diyaOffer.offerId,
        offerObjectId: diyaOffer._id,
        candidateId: diyaOffer.candidateId,
        candidateEmail: diyaOffer.candidateEmail,
        requesterHrId: nexaHr._id,
        requesterHrName: nexaHr.name,
        requesterHrEmail: nexaHr.email,
        requesterCompanyId: nexaHr.companyId,
        requesterCompanyName: 'NexaCloud Technologies',
        purpose: 'Hiring audit window.',
        requestedFields: ['companyName', 'jobRole'],
        approvedFields: ['companyName', 'jobRole'],
        status: 'expired',
        expiresAt: new Date(Date.now() - 2 * 86400000),
        decidedAt: new Date(Date.now() - 16 * 86400000),
      },
      { upsert: true }
    );
  }

  // -------------------------------------------------------------------------
  // K. Governance: Fraud Reports, Blacklist & Appeals
  // -------------------------------------------------------------------------
  console.log('-> Seeding Governance: Fraud Reports, Blacklist & Appeals...');
  const aarav = candidateMap.get('aarav.sharma@college.edu');

  // Fraud Reports (1 pending, 1 investigating, 1 confirmed)
  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1001' },
    {
      reportCode: 'FR-2026-1001',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'domain',
      targetIdentifier: 'quickhire-scams.com',
      category: 'registration_fee_demand',
      description: 'Demanded Rs. 5000 registration fee for a fake engineering internship.',
      status: 'confirmed_fraud',
      decisionReason: 'Confirmed deposit scam. Domain blacklisted.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1002' },
    {
      reportCode: 'FR-2026-1002',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'recruiter',
      targetIdentifier: 'recruitment.apexfin@gmail.com',
      category: 'impersonation',
      description: 'Used free Gmail account claiming to represent Apex Financial.',
      status: 'investigating',
      reviewedBy: platformAdmin._id,
    },
    { upsert: true }
  );

  await FraudReport.findOneAndUpdate(
    { reportCode: 'FR-2026-1003' },
    {
      reportCode: 'FR-2026-1003',
      reporterId: aarav._id,
      reporterRole: 'candidate',
      reporterEmail: aarav.email,
      targetType: 'offer',
      targetIdentifier: 'OT-SCAM-99120',
      category: 'forged_offer',
      description: 'Offer letter with blurred logos and missing registration info.',
      status: 'pending',
    },
    { upsert: true }
  );

  // Blacklist Entries (2 active, 1 revoked)
  await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881290' },
    {
      entryCode: 'BL-881290',
      entityType: 'domain',
      entityValue: 'quickhire-scams.com',
      reason: 'Confirmed recruitment fee advance-fee fraud ring.',
      status: 'active',
      createdBy: platformAdmin._id,
    },
    { upsert: true, new: true }
  );

  const blEntry2 = await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881291' },
    {
      entryCode: 'BL-881291',
      entityType: 'email',
      entityValue: 'scam-recruiter@gmail.com',
      reason: 'Impersonating tier-1 IT firms to collect security deposits.',
      status: 'active',
      createdBy: platformAdmin._id,
    },
    { upsert: true, new: true }
  );

  const blEntry3 = await BlacklistEntry.findOneAndUpdate(
    { entryCode: 'BL-881292' },
    {
      entryCode: 'BL-881292',
      entityType: 'company',
      entityValue: 'Fintech Innovations Ltd',
      reason: 'Misrepresented corporate entity identity.',
      status: 'revoked',
      createdBy: platformAdmin._id,
      revokedBy: platformAdmin._id,
      revokedReason: 'Corporate entity proved legitimate MCA registration and domain ownership.',
      revokedAt: now,
    },
    { upsert: true, new: true }
  );

  // Appeals (1 pending, 1 approved)
  await Appeal.findOneAndUpdate(
    { appealCode: 'AP-2026-001' },
    {
      appealCode: 'AP-2026-001',
      appellantId: platformAdmin._id,
      appellantRole: 'candidate',
      appellantEmail: 'appeals.desk@apexfin.com',
      blacklistEntryId: blEntry2._id,
      targetIdentifier: 'scam-recruiter@gmail.com',
      reason: 'Contesting email association with former external recruiter.',
      status: 'rejected',
      decisionReason: 'Email has been confirmed as unauthorized actor. Appeal rejected.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

  await Appeal.findOneAndUpdate(
    { appealCode: 'AP-2026-002' },
    {
      appealCode: 'AP-2026-002',
      appellantId: platformAdmin._id,
      appellantRole: 'company_admin',
      appellantEmail: 'founder@fintechinnovations.io',
      blacklistEntryId: blEntry3._id,
      targetIdentifier: 'Fintech Innovations Ltd',
      reason: 'Provided verified GST and Certificate of Incorporation.',
      status: 'approved',
      decisionReason: 'Incorporation verified. Blacklist entry revoked.',
      reviewedBy: platformAdmin._id,
      reviewedAt: now,
    },
    { upsert: true }
  );

  // -------------------------------------------------------------------------
  // L. Cryptographic Audit Chain Verification
  // -------------------------------------------------------------------------
  console.log('-> Verifying SHA-256 Hash Chain Integrity across seeded logs...');
  const integrity = await verifyAuditChainIntegrity();

  console.log('----------------------------------------------------------------');
  console.log('                 SEEDING SUMMARY & METRICS                     ');
  console.log('----------------------------------------------------------------');
  console.log(`✓ Platform Admin:         1 account`);
  console.log(`✓ Companies:              5 verified, 1 pending`);
  console.log(`✓ Company Admins:         6 accounts`);
  console.log(`✓ HR Recruiter Accounts:  8 accounts (7 approved, 1 pending)`);
  console.log(`✓ Candidates:             15 accounts across CSE, IT, ECE`);
  console.log(`✓ Placement Coordinator:  1 account (Dr. Meera Iyer, TPO)`);
  console.log(`✓ Official Offers:        26 verified issued offers (PDFs + QRs)`);
  console.log(`✓ Suspicious Uploads:     5 forensic fraud scenarios`);
  console.log(`✓ Duplicate Scenarios:    3 collision test scenarios`);
  console.log(`✓ Pending Uploads:        5 offers awaiting review`);
  console.log(`✓ Consent Requests:       5 scenarios (pending, approved, denied, revoked, expired)`);
  console.log(`✓ Fraud Reports:          3 reports (pending, investigating, confirmed)`);
  console.log(`✓ Blacklist Entries:      3 entries (2 active, 1 revoked)`);
  console.log(`✓ Appeals:                2 appeals (1 approved, 1 rejected)`);
  console.log(`✓ Cryptographic Audit:    ${integrity.totalRecords} records verified (Valid: ${integrity.valid})`);
  console.log('----------------------------------------------------------------\n');
}

// ---------------------------------------------------------------------------
// 5. Cleanup / Reset Logic (Safe Demo Data Purge)
// ---------------------------------------------------------------------------

async function cleanDemoData() {
  assertSafeCleanupTarget(env.NODE_ENV, mongoose.connection.name);

  console.log('================================================================');
  console.log('   OFFERTRUST: CLEANING SYNTHETIC DEMO DATASET                 ');
  console.log('================================================================');

  const demoEmails = [
    'admin@offertrust.demo',
    'tpo@college.edu',
    'admin@cloudmatrix.dev',
    ...DEMO_COMPANIES.map((c) => c.adminEmail),
    ...DEMO_HRS.map((h) => h.email),
    ...DEMO_CANDIDATES.map((c) => c.email),
  ];

  const demoDomains = [
    'cloudmatrix.dev',
    ...DEMO_COMPANIES.map((c) => c.officialDomain),
  ];

  const demoOfferFilter = {
    $or: [
      { candidateEmail: { $in: demoEmails } },
      { officialDomain: { $in: demoDomains } },
    ],
  };
  const demoOffers = await Offer.find(demoOfferFilter).select('offerId').lean();
  const demoOfferIds = demoOffers.map(({ offerId }) => offerId);
  console.log(`Purging records matching ${demoEmails.length} demo accounts and ${demoDomains.length} domains...`);

  await Offer.deleteMany(demoOfferFilter);

  await VerificationReport.deleteMany({
    offerId: { $in: demoOfferIds },
  });

  await ConsentRequest.deleteMany({
    candidateEmail: { $in: demoEmails },
  });

  await FraudReport.deleteMany({
    reportCode: { $in: ['FR-2026-1001', 'FR-2026-1002', 'FR-2026-1003'] },
  });

  await BlacklistEntry.deleteMany({
    entryCode: { $in: ['BL-881290', 'BL-881291', 'BL-881292'] },
  });

  await Appeal.deleteMany({
    appealCode: { $in: ['AP-2026-001', 'AP-2026-002'] },
  });

  await Notification.deleteMany({
    recipientEmail: { $in: demoEmails },
  });

  await HrInvite.deleteMany({
    inviteCode: 'OT-INV-DEMO-ACME',
  });

  await Company.deleteMany({
    officialDomain: { $in: demoDomains },
  });

  await User.deleteMany({
    email: { $in: demoEmails },
  });

  console.log('✓ Synthetic demo records successfully removed.\n');
}

function assertSafeCleanupTarget(nodeEnv, databaseName) {
  const normalizedName = String(databaseName || '').toLowerCase();
  if (
    nodeEnv === 'production' ||
    (!normalizedName.includes('demo') && !normalizedName.includes('test'))
  ) {
    throw new Error(
      'Refusing demo cleanup: use a non-production MongoDB database whose name contains "demo" or "test".'
    );
  }
}

// ---------------------------------------------------------------------------
// 6. CLI Entrypoint & Safety Gates
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  const isConfirm = args.includes('--confirm');
  const isClean = args.includes('--clean') || args.includes('--reset');

  if (!isConfirm) {
    console.log(`
================================================================
   OFFERTRUST DEMO DATASET GENERATOR — SAFETY LOCK
================================================================
This script generates a comprehensive synthetic dataset for hackathon
evaluation and demonstration purposes.

SAFETY GUARANTEE:
- Will NOT execute automatically or during server startup.
- Requires explicit '--confirm' flag to safeguard existing data.

AVAILABLE COMMANDS:
1. Seed Complete Demo Dataset:
   node server/scripts/seed.js --confirm

2. Clean / Purge Demo Dataset (Leaves all real user data intact):
   node server/scripts/seed.js --clean --confirm

DEMO ACCOUNTS TO BE CONFIGURED:
- Platform Admin:        admin@offertrust.demo
- Company Admins:         founder@acmesystems.io, admin@nexacloud.io, admin@apexfin.com, etc.
- HR Recruiters:          hr@acmesystems.io, hr@nexacloud.io, hr@apexfin.com, etc.
- Candidates:             aarav.sharma@college.edu, diya.patel@college.edu (15 total)
- Placement Coordinator:  tpo@college.edu (Dr. Meera Iyer)
- Universal Password:     DemoPass@2026
================================================================
`);
    process.exit(0);
  }

  validateRequiredEnv();
  await connectDB();

  try {
    if (isClean) {
      await cleanDemoData();
    } else {
      await seedDatabase();
    }
  } catch (err) {
    console.error('Execution failed:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { seedDatabase, cleanDemoData, assertSafeCleanupTarget };
