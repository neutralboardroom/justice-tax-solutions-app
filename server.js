require('dotenv').config();
if(process.env.RENDER==='true') process.env.NODE_ENV='production';
const hosted=process.env.NODE_ENV==='production';
const configuredKey=process.env.JWT_SECRET||process.env.SESSION_SECRET||'';
const keyReady=configuredKey.length>=32&&!configuredKey.includes('dev-change-me');
if(hosted&&!keyReady)process.env.JWT_SECRET=require('node:crypto').randomBytes(48).toString('hex');

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const { UPLOAD_LIMITS, uploadErrorPayload, isMultipartRequest } = require('./src/uploadSafety');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Stripe = require('stripe');
const { Webhook: SvixWebhook } = require('svix');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { VERSION: IRS_RESOLUTION_ENGINE_VERSION, QUESTIONNAIRE: IRS_RESOLUTION_QUESTIONNAIRE, buildLibrarySummary: buildIrsResolutionLibrarySummary, recommendResolutionPath, createMappingRecord: createIrsResolutionMappingRecord, buildQaChecklist: buildIrsResolutionQaChecklist } = require('./src/irsResolutionFormEngine');
const { VERSION: OFFICIAL_RELEASE_VERSION, RELEASE_CHECKS: OFFICIAL_RELEASE_CHECKS, summarizeFieldInventory, normalizeGateRecord, evaluateFormRelease, buildPaidPilotCase } = require('./src/officialFormOperationalRelease');
const { VERSION: INDIVIDUAL_ENGINE_VERSION, QUESTIONS: INDIVIDUAL_TAX_QUESTIONS, recommend: recommendIndividualTaxForms, summary: buildIndividualTaxFormSummary } = require('./src/individualTaxFormEngine');
const { VERSION: SIMPLE_1040_VERSION, SOURCE: SIMPLE_1040_SOURCE, PILOT_POLICY: SIMPLE_1040_POLICY, INTERVIEW_QUESTIONS: SIMPLE_1040_QUESTIONS, buildFieldMapReport: buildSimple1040FieldMapReport, buildInterviewState: buildSimple1040InterviewState, buildCompletionPlan: buildSimple1040CompletionPlan, createDraftPdfBuffer: createSimple1040DraftPdfBuffer, buildReadiness: buildSimple1040Readiness } = require('./src/form1040SimpleW2');
const { VERSION: CREDITS_DEPENDENTS_VERSION, SOURCES: CREDITS_DEPENDENTS_SOURCES, FORM_POLICIES: CREDITS_DEPENDENTS_POLICIES, ROUTING_QUESTIONS: CREDITS_DEPENDENTS_QUESTIONS, buildLibrary: buildCreditsDependentsLibrary, recommendForms: recommendCreditsDependentsForms, organizer: buildCreditsDependentsOrganizer, buildEicCompletionPlan, eicFieldMapReport, createEicDraftPdfBuffer, build8880CompletionPlan, form8880FieldMapReport, create8880DraftPdfBuffer, calculate8880, readiness: buildCreditsDependentsReadiness } = require('./src/creditsDependentsFormEngine');
const { VERSION: OPERATIONAL_GATE_VERSION, EXTERNAL_CONTROLS, mappingSummary: buildSemanticMappingSummary, sampleQaSummary: buildSampleQaSummary, normalizeEvidence: normalizeOperationalEvidence, evaluateOperationalLaunch } = require('./src/productionOperationalGate');
const { VERSION: OFFICIAL_IRS_WORKSPACE_VERSION, buildCatalog: buildOfficialIrsCatalog, buildGuidedSchema: buildOfficialIrsGuidedSchema, validateAnswers: validateOfficialIrsAnswers, createOfficialDraftPdfBuffer: createOfficialIrsDraftPdfBuffer, buildSafeSampleAnswers: buildOfficialIrsSafeSampleAnswers, buildControlledPaidPilotGate: buildOfficialIrsPaidPilotGate, buildReadinessMatrix: buildComprehensiveOfficialIrsReadinessMatrix } = require('./src/officialIrsFormWorkspace');
const mfa = require('./src/mfa');
const transactionalEmail = require('./src/transactionalEmail');
const privacyAssurance = require('./src/privacyAssurance');
const operationalPolicies = require('./src/operationalPolicies');
const commercialTerms = require('./src/commercialTerms');
const professionalMembershipPricing = require('./src/professionalMembershipPricing');
const { buildStartHere: buildV24StartHere } = require('./src/v24StartHere');
const taxCalculationEngine = require('./src/taxCalculationEngine');
const xfaCompatibility = require('./src/xfaCompatibility');
const { VERSION: FREE_SERVICE_VERSION, buildFreeServiceModel, evaluateFreeEligibility, newYorkReadinessCatalog } = require('./src/freeServiceModel');
const { VERSION: NATIONWIDE_FREEMIUM_VERSION, buildNationwideFreemiumModel, comparisonSnapshot, stateCoverage, evaluateNationwideJurisdiction } = require('./src/nationwideFreemium');
const guidedJourney = require('./src/guidedJourney');
const guidedReturnPreparation = require('./src/guidedReturnPreparation');
const guidedExpansionLedger = require('./src/guidedExpansionLedger');
const { dependencyEvidenceSummary, dependencySbom } = require('./src/dependencyProvenance');
const professionalDirectory = require('./src/professionalDirectory');
const professionalProfileOperations = require('./src/professionalProfileOperations');
const { buildV20LiveReadiness, publicV20Readiness } = require('./src/v20LivePortfolio');
const { buildV22ControlPlane, publicV22ControlPlane } = require('./src/v22ControlPlane');
const { buildActivationReadiness, publicActivationReadiness } = require('./src/v22ActivationReadiness');


const store = require('./src/storage');
const { STARTING_PATHS, FEDERAL_MVP_FORMS, NY_MVP_FORMS, NYC_MVP_WORKFLOWS, analyzeCase } = require('./src/taxRules');
const { configuredVendors, runAiSummary, runGuidedQuestionHelp, aiDocumentReadiness } = require('./src/aiVendors');
const { TAX_FORM_CATALOG, catalogSummary, workflowCoverage, ioReferenceAuditForTaxBuild } = require('./src/taxCatalog');
const { REVIEW_ROLES, REVIEW_TIERS, buildReviewPlan, professionalPublicView } = require('./src/proReview');
const { ROLE_PERMISSIONS, hasPermission, publicPermissions } = require('./src/permissions');
const { INTERNAL_HTML_PAGES, htmlAccessLevel, isNoindexHtmlPath, isInternalApiPath, buildAllowedOrigins, corsOriginCallback, normalizeOrigin, adminTokenFromHeader, hasAdminTokenQuery } = require('./src/accessPolicy');
const { PREPARER_COMPLIANCE_REQUIREMENTS, checklistForCase, professionalComplianceScore, releaseGateStatus } = require('./src/compliance');
const { COMPETITOR_MAP, WORKFLOW_PATTERNS, FEATURE_INSPIRATION_LEDGER, competitorSummary } = require('./src/competitorIntel');
const { TAX_DOCUMENT_TYPES, FIELD_FILL_TARGETS, classifyDocument, buildFieldFillPlan, workpaperBinderForCase } = require('./src/documentIntelligence');
const { buildVerificationQueue } = require('./src/documentExtraction');
const { validateDocumentFile } = require('./src/documentValidation');
const { verifyScannerCallback } = require('./src/malwareScanning');
const { documentPipelineReadiness, ingestUploadedDocument, resumeDocumentProcessing, analysisForReview, reviewDocumentAnalysis, releaseCustomerSummary, customerSummary, safeDocumentSummary } = require('./src/documentPipeline');
const privateObjectStorage = require('./src/privateObjectStorage');
const { NOTICE_ACTION_CATALOG, noticeCatalogSummary } = require('./src/noticeCatalog');
const { FIRST_FORM_WAVES, FIELD_MAPPING_POLICY, ingestOfficialFormsZip, mappingQueue, buildMappingDraft, uploadReadinessGuide, formPrioritySummary, OFFICIAL_FORM_SOURCE_CATALOG, FORM_SOURCE_COLLECTION_POLICY, CONTROLLED_MAPPING_STAGES, officialSourceCatalog, validateOfficialSourceUrl, seedOfficialSourceCatalog, createOfficialSourceRecord, listOfficialFormSources, buildOfficialSourceInventory, buildSourceDrivenMappingDraft, buildDownloadVsUploadGuide, buildControlledMappingPlan, buildOfficialUrlDiscoveryGuide, buildOfficialUrlCaptureGuide, captureOfficialPdfFromSource, captureOfficialPdfBuffer } = require('./src/officialForms');
const { TAX_PROBLEM_PLAYBOOKS, TOMORROW_FORM_UPLOAD_CHECKLIST, buildCaseActionPlan, buildStaffTasks, mergeTaskBoard } = require('./src/workflowEngine');
const { CLIENT_CONSENT_MODEL, buildLiveReadiness, consentFromBody, consentValidation, buildCaseClientReadiness } = require('./src/liveOps');
const { LIVE_SERVICE_LEVELS, LIVE_CLIENT_JOURNEY, OPERATING_POLICIES, chooseServiceFit, buildClientJourney, buildIntakeQualityGate, buildStaffSlaBoard, buildLaunchPolishAudit } = require('./src/liveLaunch');
const { BRAND_SYSTEM, UX_POLISH_AUDIT } = require('./src/brandUx');
const { buildSimpleCaseStatus, buildCustomerExperienceReport, prelaunchQualityChecklist } = require('./src/customerExperience');
const { IMPROVEMENT_AUDIT, buildLivePilotGate, buildFounderNextActions, buildSecurityPlanReport, buildPilotCaseBoard, buildEmailTemplateInventory } = require('./src/pilotLaunch');
const { buildProductionConfigReport, buildSensitiveUploadPolicy, validateSensitiveUploadRequest, scanUploadBuffer, STORAGE_PROVIDERS, MALWARE_SCAN_PROVIDERS, EMAIL_TEMPLATES, RENDER_DEPLOYMENT_CHECKLIST, DATABASE_ADAPTERS, STORAGE_ADAPTER_INTERFACE, MALWARE_QUARANTINE_WORKFLOW, TRANSACTIONAL_EMAIL_DELIVERY_POLICY, STAFF_APPROVAL_MFA_POLICY, PILOT_STAGE_GATES, renderChecklistStatus, emailProviderStatus, databaseAdapterStatus, storageAdapterStatus, staffApprovalMfaStatus, pilotStageGateReport } = require('./src/productionConfig');
const { buildCustomerStatusCopy, buildStaffWorkflowBoard, buildUploadSafetyGuide, buildLaunchStageChecklist, buildOfficialFormReadinessMatrix, buildReferralPartnerGuide, buildDemoDataPreview, seedDemoData } = require('./src/pilotWorkflow');
const { AI_FIRST_FORM_COMPLETION_POLICY, FORM_COMPLETION_PIPELINE, FORM_INTERVIEW_LIBRARY, buildQuestionnaire, buildFormCompletionPlan, buildAutomationRoadmap, buildSampleFillAudit, buildExceptionReviewQueue, normalizeFormNumber } = require('./src/formAutomation');
const { PRICING_TIERS, FREEMIUM_SERVICE_LADDER, buildPublicPricingSchedule, estimatePrice, buildStaffPricingGuide, buildReviewLevelPricing, recommendReviewLevel } = require('./src/pricingCatalog');
const { buildCompetitorMarketResearch, buildLiveOnlineConsultationProducts, estimateLiveConsultation } = require('./src/consultationMarket');
const { buildProfessionalSessionProducts, buildSessionRouting, buildPreSessionReadiness, buildProfessionalAgenda, estimateProfessionalSession, createSessionRequest, buildSessionBoard, buildProfessionalRoom } = require('./src/professionalSessions');
const { buildCalendarIntegrationGuide, buildAppointmentOptions, professionalCalendarRecord, listProfessionalCalendarConfigs, buildSchedulingReadiness, createAppointmentSchedulingRequest, updateProfessionalSessionSchedule, buildAppointmentSchedulingBoard } = require('./src/calendarIntegrations');
const { buildProductionSecurityReadiness, buildSensitiveDataHandlingRunbook, buildAccessControlAudit, buildSecurityLaunchBlockers, buildStaffSecurityGoLiveChecklist } = require('./src/productionSecurity');
const { IRS_9465_OFFICIAL_SOURCE, IRS_9465_OUTPUT_POLICY, build9465FieldMapReport, build9465CompletionPlan, build9465OutputReadiness, build9465SampleCases, build9465SampleFillAudit, build9465VerificationSheet, create9465DraftPdfBuffer, record9465QaStatus } = require('./src/form9465Output');
const { IRS_433F_OFFICIAL_SOURCE, IRS_433F_OUTPUT_POLICY, build433FFieldMapReport, build433FOrganizerSchema, build433FCompletionPlan, build433FOutputReadiness, build433FSampleCases, build433FSampleFillAudit, build433FVerificationSheet, create433FDraftPdfBuffer } = require('./src/form433FOutput');
const { AUTHORIZATION_OUTPUT_POLICY, IRS_AUTHORIZATION_SOURCES, buildAuthorizationFieldMapReport, buildAuthorizationOrganizerSchema, buildAuthorizationCompletionPlan, buildAuthorizationOutputReadiness, buildAuthorizationSampleCases, buildAuthorizationSampleFillAudit, buildAuthorizationVerificationSheet, createAuthorizationDraftPdfBuffer } = require('./src/formAuthorizationBundle');
const { APPEALS_ABATEMENT_POLICY, IRS_APPEALS_ABATEMENT_SOURCES, buildAppealsAbatementFieldMapReport, buildAppealsAbatementOrganizerSchema, buildAppealsAbatementCompletionPlan, buildAppealsAbatementOutputReadiness, buildAppealsAbatementSampleCases, buildAppealsAbatementSampleFillAudit, buildAppealsAbatementVerificationSheet, createAppealsAbatementDraftPdfBuffer } = require('./src/formAppealsAbatementBundle');
const { IRS_1040X_OFFICIAL_SOURCE, IRS_1040X_OUTPUT_POLICY, build1040XFieldMapReport, build1040XOrganizerSchema, build1040XCompletionPlan, build1040XOutputReadiness, build1040XSampleCases, build1040XSampleFillAudit, build1040XVerificationSheet, create1040XDraftPdfBuffer } = require('./src/form1040XAmendmentBundle');
const { REFUND_BANK_PRODUCT_POLICY, buildRefundBankProductReadiness } = require('./src/refundBankProductReadiness');
const { PROFESSIONAL_OPERATIONS_POLICY, CREDENTIAL_REQUIREMENT_MATRIX, SIGNOFF_TYPES, professionalCredentialProfile, buildCredentialVerificationPlan, buildProfessionalOperationsReadiness, buildCredentialRenewalQueue, buildProfessionalAssignmentMatrix, recommendCaseReviewer, createProfessionalSignoff, buildClientReviewerDisclosure, buildProfessionalOperationsBoard } = require('./src/professionalOperations');
const { PAYMENT_QUOTE_EMAIL_POLICY, TRANSACTIONAL_EMAIL_TEMPLATES_V2, buildPaymentQuoteEmailWorkflow, createQuoteRecord, approveQuote, createPaymentRequestFromQuote, createSafeMessageEvent, createAppointmentMessage, buildPaymentOperationsBoard, buildCasePaymentSummary } = require('./src/paymentWorkflow');
const { SERVICE_PAGES, buildMarketingConversionPlan, buildCampaignLandingChecklist, buildSeoServicePageRoadmap, listMarketingPages, getMarketingPage } = require('./src/marketingConversion');
const { ANALYTICS_EVENT_TAXONOMY, CAMPAIGN_FIELDS, buildStaffCockpit, buildConversionFunnel, buildMarketingAttribution, buildOperationalAlerts, buildAnalyticsImplementationPlan, sanitizeAnalyticsPayload } = require('./src/staffCockpitAnalytics');
const { PRIVATE_PILOT_RELEASE_POLICY, buildPrivatePilotReleaseCandidate, buildPrivatePilotRegressionChecklist, buildPilotUserScenarioMatrix, buildComplianceCopyAudit, buildPilotMarketingSafetyReview, buildPrivatePilotGoNoGoReport, buildPilotReleasePacket, recordPilotReleaseDecision } = require('./src/privatePilotRelease');
const { IRS_9465_CAPTURE_PROFILE, IRS_9465_VISUAL_QA_POLICY, ensure9465OfficialSource, inspectCaptured9465Pdf, build9465PdfCaptureReadiness, build9465VisualFieldQaPlan, build9465VisualSampleQa, create9465VisualQaPacketBuffer, record9465VisualQaStatus, build9465VisualQaBoard } = require('./src/form9465VisualQa');
const { FORM_9465_FILL_ENGINE_POLICY, FORM_9465_RELEASE_GATES, build9465OverlayTemplate, build9465FillPlan, build9465FillEngineReadiness, create9465SampleFilledOverlayPdfBuffer, record9465FillEngineStatus, build9465FillEngineBoard } = require('./src/form9465FillEngine');
const { FORM_9465_CAPTURE_UPLOAD_FALLBACK_POLICY, build9465CaptureUploadFallbackPlan, build9465CoordinateLockChecklist, upload9465OfficialPdfFallback, record9465CoordinateLockStatus, build9465CoordinateLockBoard, build9465FinalOutputGateReport, create9465CoordinateLockPacketPdfBuffer } = require('./src/form9465CoordinateLock');
const { FORM_9465_OFFICIAL_SAMPLE_OUTPUT_POLICY, build9465VisualOverlayComparisonPlan, build9465OfficialSampleOutputPreview, build9465OfficialSampleOutputReadiness, record9465OfficialSampleQaStatus, build9465OfficialSampleQaBoard, create9465OfficialSampleOutputPacketPdfBuffer } = require('./src/form9465OfficialSample');
const { FORM_9465_CLIENT_RELEASE_POLICY, build9465ClientVerificationChecklist, create9465ClientVerificationRecord, build9465ProfessionalReleaseGate, record9465ProfessionalReleaseStatus, build9465PrintSignatureDraftReadiness, create9465PrintSignatureDraftPacketPdfBuffer, build9465ReleaseGateBoard } = require('./src/form9465ClientRelease');
const { FORM_9465_FINAL_RELEASE_POLICY, build9465FinalOutputGateAudit, build9465ClientReadyDraftPath, record9465FinalReleaseAuditStatus, build9465FinalReleaseBoard, create9465ClientReadyDraftPacketPdfBuffer } = require('./src/form9465FinalRelease');
const { FORM_9465_OPERATIONAL_QA_POLICY, build9465OperationalCaptureTest, build9465TrueCoordinateQaWorkflow, record9465TrueCoordinateQaStatus, build9465OperationalQaBoard, build9465FinalReleaseReadinessFromOperationalQa, create9465OperationalQaPacketPdfBuffer } = require('./src/form9465OperationalQa');
const { FORM_9465_CAPTURE_COMPLETION_POLICY, build9465CaptureCompletionReadiness, build9465CoordinateLockSimulationPlan, record9465CaptureCompletionStatus, build9465StaffApprovalGateReport, build9465CaptureCompletionBoard, create9465CaptureCompletionPacketPdfBuffer } = require('./src/form9465CaptureCompletion');
const { PUBLIC_LAUNCH_POLICY, buildPublicLaunchAudit, buildPublicLaunchActionPlan, buildUserValuePolishPlan, buildLaunchConversionChecklist, buildTrustAndSafetyCopyMatrix, buildStaffPublicLaunchControlRoom, buildVersionPackagingAudit, buildStaffPublicSeparationAudit, recordPublicLaunchDecision } = require('./src/publicLaunchAudit');
const { buildPublicLaunchCompletionAudit, buildTaxNoticeNextStepGuide } = require('./src/publicLaunchCompletion');
const { buildTaxpayerActionCenter, buildReviewLevelSelfCheck } = require('./src/taxpayerActionCenter');
const { buildDocumentSafetyCenter, buildPublicLaunchCloseoutPlan } = require('./src/documentSafetyCenter');
const { buildTaxUrgencyTriage, buildTaxUrgencyTriageGuide } = require('./src/taxUrgencyTriage');
const { buildPublicLaunchRoadmap, buildOwnerPublicLaunchChecklist } = require('./src/publicLaunchRoadmap');
const { buildRealUserLaunchReadiness, buildFirstRealUserOperatingPlan, buildRealUserSafetyCheck } = require('./src/realUserLaunch');
const { buildRealUserGoLiveGate, buildFirstPublicUserStartGuide, buildPreSubmitRealUserCheck, buildLaunchDayRunbook } = require('./src/realUserGoLive');
const { buildSafeTaxSummaryBuilderGuide, buildSafeTaxSummary, buildPublicLaunchFinalReadinessChecklist } = require('./src/safeSummaryBuilder');
const { buildAfterYouStartGuide, buildPostSubmitExpectationCheck, buildFirstCaseFollowupBoard } = require('./src/afterStartGuidance');
const { buildFirstUserFeedbackGuide, buildFirstUserFeedbackRecord, buildFirstUserFeedbackBoard } = require('./src/firstUserFeedback');
const { buildFinalControlledPublicLaunchCloseout, buildDeploymentPreparationChecklist, buildPublicNavigationAudit, buildFirstCohortStaffOperatingGuide, buildComplianceSourceFreshness, buildPrivacySafeAnalyticsAudit } = require('./src/controlledLaunchCloseout');
const { buildExperiencePolishAudit, buildRoleBasedStartMap, buildDashboardUxGuidance, buildStaffUxGuidance, buildPublicLanguageSafetyMatrix } = require('./src/uxRefinement');
const { buildSpanishLanguageAudit, buildSpanishPublicStartMap, buildSpanishStaffGuidance, buildSpanishMarketingCopyMatrix } = require('./src/spanishUx');
const { buildPublicStartMap, buildUnifiedIntakeResult, buildPersonalFilingReadiness, buildBusinessFilingReadiness, buildAmendmentOpportunitySummary, buildTruthCheckSummary, buildStaffQueueRecord, buildUnifiedStartReadinessAudit } = require('./src/unifiedTaxStart');
const { PRIOR_RETURN_REVIEW_MARKETING, buildPriorReturnReviewMarketingAudit, buildPriorReturnReviewMarketingCopy, buildPriorReturnReviewDashboardGuidance } = require('./src/priorReturnReviewMarketing');
const { buildFullPlatformPolishAudit, buildCustomerLanguagePolishChecklist, buildPublicJourneyPolishMap, buildStaffDashboardPolishMap, buildSitewideSafeCopyMatrix } = require('./src/platformPolishAudit');
const { buildNonFormPlatformReadinessCloseout, buildOfficialPdfIntakeInfrastructure, buildUploadSafetyReadinessAudit, buildDeploymentReadinessCloseout, buildSpanishParityNextPolish, NO_MORE_FORMS_WITHOUT_OFFICIAL_PDF_POLICY, ingestOfficialPdfUploads } = require('./src/officialPdfIntakeInfrastructure');
const { CUSTOMER_FLOW_QUALITY_GATE, STAFF_DAILY_OPERATING_MAP, PRICING_MESSAGE_ALIGNMENT, SPANISH_PARITY_ACTION_PLAN, MARKETING_SAFETY_REVIEW, OFFICIAL_PDF_READINESS_LADDER, DEPLOYMENT_SMOKE_TEST_PLAN, buildContinuityPolishAudit } = require('./src/platformContinuityPolish');
const { DATA_PRESERVATION_POLICY, SAVE_RESUME_MODEL, buildDraftPayload, publicDraft, buildPersistenceReadiness, buildDeploymentDataPreservationChecklist, buildSaveResumeReadiness, buildDataContinuityAudit } = require('./src/dataContinuity');
const { HOMEPAGE_STABILITY_RULE, RELEASE_DATA_PRESERVATION_GATES, SAVE_RESUME_CONTINUITY_MAP, QUOTE_PAYMENT_PRESERVATION, DEPLOYMENT_RELEASE_CHECK_SEQUENCE, buildReleaseContinuityAudit, buildProfessionalWorkDraftPayload, recordReleaseContinuityCheck, recordQuotePaymentPreservationCheck } = require('./src/releaseContinuity');

const app = express();
const PORT = process.env.PORT || 10000;
const APP_VERSION = require('./package.json').version;
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DEFAULT_PUBLIC_BASE_URL = process.env.DEFAULT_PUBLIC_BASE_URL || PUBLIC_BASE_URL;
const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'dev-change-me-before-production';
const SESSION_COOKIE = 'jts_session';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'owner-dev-token');
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-06-20' }) : null;
const PAYMENT_SUCCESS_URL = process.env.PAYMENT_SUCCESS_URL || `${PUBLIC_BASE_URL}/dashboard.html?payment=success`;
const PAYMENT_CANCEL_URL = process.env.PAYMENT_CANCEL_URL || `${PUBLIC_BASE_URL}/pricing.html?payment=cancelled`;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: UPLOAD_LIMITS
});

const ALLOWED_CORS_ORIGINS = buildAllowedOrigins({ publicBaseUrl: PUBLIC_BASE_URL, defaultPublicBaseUrl: DEFAULT_PUBLIC_BASE_URL, env: process.env, port: PORT });
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many account requests. Please wait and try again.' }
});
const professionalInterestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many professional inquiries from this connection. Please try again later.' }
});
const professionalProfileFeedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many profile correction requests from this connection. Please try again later.' }
});
const guidedJourneyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many guided tax requests from this connection. Please wait and try again.' }
});
const humanConsultationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many consultation requests from this connection. Please wait and try again.' }
});

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 1));
app.use(helmet({
  contentSecurityPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  hsts: process.env.NODE_ENV === 'production' ? { maxAge: 15552000, includeSubDomains: true, preload: false } : false
}));
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), browsing-topics=()');
  next();
});
app.use(cors({ origin: corsOriginCallback(ALLOWED_CORS_ORIGINS), credentials: true }));
// Keep the public reference tools available during a storage or key migration.
app.get('/release.json',(req,res)=>res.set('Cache-Control','no-store').json({
 product:'justice-tax-solutions',version:APP_VERSION,commit:process.env.RENDER_GIT_COMMIT||null,
 submissionsAvailable:!hosted||Boolean(keyReady&&store.status().operational_postgres)
}));
if(hosted)app.use((req,res,next)=>{
 if(['GET','HEAD','OPTIONS'].includes(req.method))return next();
 if(!keyReady||!store.status().operational_postgres)
  return res.status(503).json({ok:false,error:'Account changes and submissions are temporarily unavailable. Please use the public planning tools.'});
 return next();
});
app.use(store.requestTransactionMiddleware);

app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(501).json({ ok: false, error: 'Stripe webhook is not configured.' });
    const signature = req.headers['stripe-signature'];
    const event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
    const prior = store.find('stripe_webhook_events', (row) => row.stripe_event_id === event.id && !row.deleted_at);
    if (prior && prior.status === 'processed') return res.json({ received: true, duplicate: true });
    const eventRecord = prior || store.insert('stripe_webhook_events', { stripe_event_id: event.id, stripe_event_type: event.type, status: 'processing', livemode: Boolean(event.livemode), created_by_stripe: event.created || 0 });
    const object = event.data && event.data.object ? event.data.object : {};
    if (event.type === 'checkout.session.completed') {
      const session = object;
      const metadata = session.metadata || {};
      const paymentId = metadata.payment_id || `stripe_${session.id}`;
      const existing = store.find('payments', (p) => p.id === paymentId || p.stripe_checkout_session_id === session.id);
      const product = commercialTerms.normalizeServiceKey(safeDisplay(metadata.product_type || 'tax_debt_ea_review', 80));
      const tier = pricingTierForProduct(product);
      const paymentPayload = { id: paymentId, quote_id: metadata.quote_id || '', engagement_acceptance_id: metadata.engagement_acceptance_id || '', case_id: metadata.case_id || '', email: session.customer_details ? session.customer_details.email : (metadata.email || ''), product_type: product, amount_total_cents: Number(session.amount_total || (tier ? tier.publicPriceCents : 0)), status: session.payment_status === 'paid' ? 'paid' : 'processing', stripe_checkout_session_id: session.id, stripe_payment_intent_id: session.payment_intent || '', referral_code: normalizeReferralCode(metadata.referral_code || ''), paid_at: session.payment_status === 'paid' ? new Date().toISOString() : '' };
      const payment = existing ? store.update('payments', existing.id, paymentPayload) : store.insert('payments', paymentPayload);
      if (payment.case_id && payment.status === 'paid') store.update('cases', payment.case_id, { payment_status: 'paid', selected_tier: product, paid_at: payment.paid_at, payment_id: payment.id, status: 'paid_review_ready_for_assignment' });
      const reward = payment.status === 'paid' ? createReferralRewardForPayment(payment) : null;
      store.insert('payment_events', { payment_id: payment.id, case_id: payment.case_id || '', event_type: 'checkout_session_completed', provider_event_id: event.id, status: payment.status, amount_cents: payment.amount_total_cents });
      const account = payment.case_id ? store.find('cases', (row) => row.id === payment.case_id && !row.deleted_at) : null;
      if (payment.status === 'paid' && payment.email) await deliverTransactionalEmailSafely({ to: payment.email, templateKey: 'payment_confirmation', language: account ? account.language : 'English', displayName: account ? account.name : '', caseId: payment.case_id, userId: account ? account.user_id : '', portalPath: payment.case_id ? `/dashboard.html?case=${encodeURIComponent(payment.case_id)}` : '/dashboard.html' }, req);
      store.addEvent('stripe_checkout_completed', { payment_id: payment.id, case_id: payment.case_id, product_type: product, reward_created: Boolean(reward) }, req);
    } else if (event.type === 'checkout.session.expired') {
      const payment = store.find('payments', (row) => row.stripe_checkout_session_id === object.id && !row.deleted_at);
      if (payment) store.update('payments', payment.id, { status: 'checkout_expired', expired_at: new Date().toISOString() });
      store.insert('payment_events', { payment_id: payment ? payment.id : '', case_id: payment ? payment.case_id : '', event_type: event.type, provider_event_id: event.id, status: 'expired' });
    } else if (event.type === 'payment_intent.payment_failed') {
      const payment = store.find('payments', (row) => row.stripe_payment_intent_id === object.id && !row.deleted_at);
      if (payment) store.update('payments', payment.id, { status: 'failed', failure_code: object.last_payment_error ? object.last_payment_error.code : '', failed_at: new Date().toISOString() });
      store.insert('payment_events', { payment_id: payment ? payment.id : '', case_id: payment ? payment.case_id : '', event_type: event.type, provider_event_id: event.id, status: 'failed' });
    } else if (event.type === 'charge.refunded') {
      const payment = store.find('payments', (row) => row.stripe_payment_intent_id === object.payment_intent && !row.deleted_at);
      const amount = Number(object.amount_refunded || 0);
      const refund = store.insert('refunds', { payment_id: payment ? payment.id : '', case_id: payment ? payment.case_id : '', stripe_charge_id: object.id || '', amount_cents: amount, status: amount >= Number(object.amount || 0) ? 'refunded' : 'partially_refunded', provider_event_id: event.id, refunded_at: new Date().toISOString() });
      if (payment) store.update('payments', payment.id, { status: refund.status, refunded_amount_cents: amount });
      store.insert('payment_events', { payment_id: payment ? payment.id : '', case_id: payment ? payment.case_id : '', event_type: event.type, provider_event_id: event.id, status: refund.status, amount_cents: amount });
    } else if (event.type === 'charge.dispute.created' || event.type === 'charge.dispute.closed') {
      const payment = store.find('payments', (row) => row.stripe_payment_intent_id === object.payment_intent && !row.deleted_at);
      const status = event.type.endsWith('created') ? 'disputed' : (object.status === 'won' ? 'dispute_won' : 'dispute_closed');
      if (payment) store.update('payments', payment.id, { status, dispute_id: object.id || '', dispute_status: object.status || status });
      store.insert('payment_events', { payment_id: payment ? payment.id : '', case_id: payment ? payment.case_id : '', event_type: event.type, provider_event_id: event.id, status });
    }
    store.update('stripe_webhook_events', eventRecord.id, { status: 'processed', processed_at: new Date().toISOString() });
    return res.json({ received: true });
  } catch (error) {
    store.addEvent('stripe_webhook_error', { message: error.message }, req);
    return res.status(400).json({ ok: false, error: 'Stripe webhook verification or processing failed.' });
  }
});

app.post('/api/email/resend/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    if (!process.env.RESEND_WEBHOOK_SECRET) return res.status(501).json({ ok: false, error: 'Resend webhook verification is not configured.' });
    const eventId = String(req.headers['svix-id'] || '');
    const timestamp = String(req.headers['svix-timestamp'] || '');
    const signature = String(req.headers['svix-signature'] || '');
    if (!eventId || !timestamp || !signature) return res.status(400).json({ ok: false, error: 'Missing signed webhook headers.' });
    const webhook = new SvixWebhook(process.env.RESEND_WEBHOOK_SECRET);
    const payloadText = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body || '');
    const event = webhook.verify(payloadText, { 'svix-id': eventId, 'svix-timestamp': timestamp, 'svix-signature': signature });
    const eventType = String(event.type || 'unknown').slice(0, 80);
    const providerMessageId = String((event.data && (event.data.email_id || event.data.id)) || '').slice(0, 180);
    const applied = transactionalEmail.applyProviderEvent({ store, provider: 'resend', providerEventId: eventId, eventType, providerMessageId });
    if (!applied.duplicate) store.addEvent('resend_email_webhook_processed', { event_type: eventType, matched_message: Boolean(applied.message) }, req);
    return res.json({ received: true, duplicate: applied.duplicate, matched_message: Boolean(applied.message) });
  } catch (error) {
    store.addEvent('resend_email_webhook_error', { error: String(error.message || error).slice(0, 300) }, req);
    return res.status(400).json({ ok: false, error: 'Email webhook verification or processing failed.' });
  }
});

app.use(cookieParser());
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: true, limit: '3mb' }));
app.use(rateLimit({ windowMs: 60 * 1000, limit: 180, standardHeaders: true, legacyHeaders: false }));

app.use((req, res, next) => {
  const origin = normalizeOrigin(req.get('origin') || '');
  const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(String(req.method || '').toUpperCase());
  if (isStateChanging && req.cookies && req.cookies[SESSION_COOKIE] && origin && !ALLOWED_CORS_ORIGINS.has(origin)) {
    return res.status(403).json({ ok: false, error: 'Cross-site authenticated request blocked.' });
  }
  return next();
});

app.use((req, res, next) => {
  if (isInternalApiPath(req.path) || isNoindexHtmlPath(req.path)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.use((req, res, next) => {
  const accessLevel = htmlAccessLevel(req.path);
  if (accessLevel === 'public') return next();
  const user = currentUser(req);
  const allowed = accessLevel === 'admin' ? isAdmin(user) : (accessLevel === 'staff' ? isStaff(user) : Boolean(user));
  if (!allowed) {
    const nextPath = encodeURIComponent(req.originalUrl || req.path || '/');
    const reason = accessLevel === 'admin' ? 'owner-admin-access-required' : (accessLevel === 'staff' ? 'staff-access-required' : 'account-access-required');
    return res.redirect(302, `/signin.html?next=${nextPath}&reason=${reason}`);
  }
  return next();
});

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    const page = path.basename(filePath);
    if (INTERNAL_HTML_PAGES.has(page)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store');
    }
  }
}));

function safeDisplay(value, max = 1000) {
  return String(value || '').trim().slice(0, max);
}

function normalizeEmail(value = '') {
  return safeDisplay(value, 254).toLowerCase();
}

function isReasonableEmail(value = '') {
  const email = normalizeEmail(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function parseAnswers(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(String(value)); } catch { return {}; }
}

function normalizeReferralCode(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 48);
}

function requestBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return PUBLIC_BASE_URL;
  const host = req && String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (host) {
    const proto = String((req.get('x-forwarded-proto') || req.protocol || 'https')).split(',')[0].trim() || 'https';
    return `${proto}://${host}`.replace(/\/$/, '');
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

async function deliverTransactionalEmailSafely(options = {}, req = null) {
  try {
    const result = await transactionalEmail.sendTransactionalEmail({ store, ...options, env: process.env });
    store.addEvent('transactional_email_processed', { template_key: options.templateKey || '', delivered: Boolean(result.result && result.result.delivered), provider: result.result ? result.result.provider : '' }, req);
    return result;
  } catch (error) {
    store.addEvent('transactional_email_failed', { template_key: options.templateKey || '', error: String(error.message || error).slice(0,300) }, req);
    return { error: error.message };
  }
}

function caseEmailRecipient(caseItem = {}) {
  const account = caseItem && caseItem.user_id ? store.find('users', (user) => user.id === caseItem.user_id && !user.deleted_at) : null;
  return {
    to: String((account && account.email) || caseItem.email || '').trim().toLowerCase(),
    language: (account && account.language) || caseItem.language || 'English',
    displayName: (account && account.name) || caseItem.name || '',
    userId: (account && account.id) || caseItem.user_id || ''
  };
}

async function sendCaseTransactionalEmail(caseItem, templateKey, portalPath, req = null, metadata = {}) {
  const recipient = caseEmailRecipient(caseItem || {});
  if (!recipient.to) return { skipped: true, reason: 'No customer email is available.' };
  return deliverTransactionalEmailSafely({ ...recipient, templateKey, caseId: caseItem.id || '', portalPath, metadata }, req);
}

function referralCodeFromEmail(email = '', role = 'client') {
  const local = String(email || '').split('@')[0].replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'PARTNER';
  const prefix = ['staff','admin','owner','professional'].includes(String(role || '').toLowerCase()) ? 'PRO' : 'JTS';
  const suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(2, 7) || String(Date.now()).slice(-5);
  return normalizeReferralCode(`${prefix}-${local}-${suffix}`);
}

function generateUniqueReferralCode(email = '', role = 'client') {
  for (let i = 0; i < 10; i += 1) {
    const code = referralCodeFromEmail(email, role);
    const exists = store.find('users', (u) => !u.deleted_at && (normalizeReferralCode(u.referral_code) === code || normalizeReferralCode(u.helper_code) === code));
    const exists2 = store.find('referrals', (r) => !r.deleted_at && normalizeReferralCode(r.code) === code);
    if (!exists && !exists2) return code;
  }
  return normalizeReferralCode(`JTS-${uuidv4().slice(0, 8).toUpperCase()}`);
}

function ensureReferralCode(user) {
  if (!user || !user.id) return null;
  if (normalizeReferralCode(user.referral_code)) return user;
  return store.update('users', user.id, { referral_code: generateUniqueReferralCode(user.email, user.role || 'client') }) || user;
}

function findReferrerByCode(code) {
  const normalized = normalizeReferralCode(code);
  if (!normalized) return null;
  return store.find('users', (u) => !u.deleted_at && (normalizeReferralCode(u.referral_code) === normalized || normalizeReferralCode(u.helper_code) === normalized))
    || store.find('referrals', (r) => !r.deleted_at && normalizeReferralCode(r.code) === normalized)
    || null;
}

function trackedStartLink(code, baseUrl = PUBLIC_BASE_URL, campaign = 'community-flyer') {
  const root = String(baseUrl || DEFAULT_PUBLIC_BASE_URL).replace(/\/$/, '');
  const qs = new URLSearchParams({ source: 'community_qr', campaign: safeDisplay(campaign, 80) });
  return `${root}/r/${encodeURIComponent(normalizeReferralCode(code))}?${qs.toString()}`;
}

function directReferralLink(code, baseUrl = PUBLIC_BASE_URL) {
  const root = String(baseUrl || DEFAULT_PUBLIC_BASE_URL).replace(/\/$/, '');
  return `${root}/?ref=${encodeURIComponent(normalizeReferralCode(code))}#start`;
}

function hashForAudit(value = '') {
  const salt = process.env.AUDIT_HASH_SALT || JWT_SECRET;
  return crypto.createHash('sha256').update(`${salt}:${String(value || '')}`).digest('hex').slice(0, 24);
}

function hashGuidedJourneyToken(value = '') {
  return crypto.createHash('sha256').update(`${JWT_SECRET}:guided-journey:${String(value || '')}`).digest('hex');
}

function guidedJourneyAccessToken(req) {
  return safeDisplay(req.get('x-journey-token') || '', 240);
}

function findAuthorizedGuidedJourney(req, journeyId) {
  const journey = store.find('guided_journeys', (row) => row.id === journeyId && !row.deleted_at);
  if (!journey) return null;
  const user = currentUser(req);
  if (user && journey.user_id && journey.user_id === user.id) return journey;
  const token = guidedJourneyAccessToken(req);
  if (!token || !journey.access_token_hash) return null;
  const actual = Buffer.from(hashGuidedJourneyToken(token));
  const expected = Buffer.from(String(journey.access_token_hash));
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  return journey;
}


function hashGuidedReturnPreparationToken(value = '') {
  return crypto.createHash('sha256').update(`${JWT_SECRET}:guided-return-preparation:${String(value || '')}`).digest('hex');
}

function guidedReturnPreparationAccessToken(req) {
  return safeDisplay(req.get('x-return-preparation-token') || '', 240);
}

function sealGuidedReturnPreparation(record = {}) {
  const {
    answers = {}, uncertainty_reasons = {}, history = [], verification = {},
    ...publicRecord
  } = record;
  return {
    ...publicRecord,
    secure_payload: store.sealSensitiveJson({ answers, uncertainty_reasons, history, verification }),
    answer_count: Object.keys(answers).length,
    uncertainty_count: Object.values(answers).filter((value) => value === 'not_sure').length
  };
}

function openGuidedReturnPreparation(row = {}) {
  if (!row) return null;
  const secure = store.openSensitiveJson(row.secure_payload || {});
  return {
    ...row,
    answers: secure.answers || {},
    uncertainty_reasons: secure.uncertainty_reasons || {},
    history: Array.isArray(secure.history) ? secure.history : [],
    verification: secure.verification || { sections: {}, final_confirmed: false, confirmed_at: '' }
  };
}

function findAuthorizedGuidedReturnPreparation(req, preparationId) {
  const row = store.find('guided_return_preparations', (item) => item.id === preparationId && !item.deleted_at);
  if (!row) return null;
  const user = currentUser(req);
  if (user && row.user_id && row.user_id === user.id) {
    try { return openGuidedReturnPreparation(row); } catch { return null; }
  }
  const token = guidedReturnPreparationAccessToken(req);
  if (!token || !row.access_token_hash) return null;
  const actual = Buffer.from(hashGuidedReturnPreparationToken(token));
  const expected = Buffer.from(String(row.access_token_hash));
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try { return openGuidedReturnPreparation(row); } catch { return null; }
}

function saveGuidedReturnPreparation(record) {
  const sealed = sealGuidedReturnPreparation(record);
  const existing = store.find('guided_return_preparations', (item) => item.id === record.id && !item.deleted_at);
  return existing ? store.update('guided_return_preparations', record.id, sealed) : store.insert('guided_return_preparations', sealed);
}

function saveGuidedReturnPreparationEvent(record, eventType, payload = {}, req = null) {
  const event = store.insert('guided_return_preparation_events', {
    id: `grpe_${uuidv4()}`,
    preparation_id: record.id,
    journey_id: record.journey_id || '',
    case_id: record.case_id || '',
    user_id: record.user_id || '',
    event_type: safeDisplay(eventType, 100),
    question_id: safeDisplay(payload.question_id || '', 120),
    status: safeDisplay(payload.status || record.status || '', 120),
    sample_mode: Boolean(record.sample_mode),
    uncertainty_reason: safeDisplay(payload.uncertainty_reason || '', 80),
    ...(Object.prototype.hasOwnProperty.call(payload, 'real_identifiers_included') ? { real_identifiers_included: payload.real_identifiers_included === true } : {}),
    ...(Object.prototype.hasOwnProperty.call(payload, 'professional_verification_complete') ? { professional_verification_complete: payload.professional_verification_complete === true } : {})
  });
  store.addEvent(`guided_return_preparation_${eventType}`, {
    preparation_id: record.id,
    journey_id: record.journey_id || '',
    question_id: event.question_id,
    status: event.status,
    sample_mode: event.sample_mode
  }, req);
  return event;
}

function guidedReturnRealUserGate() {
  const officialGate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  const explicitOwnerApproval = process.env.OWNER_APPROVED_GUIDED_RETURN_REAL_USER_MODE === 'true';
  return {
    ready: Boolean(officialGate.readyForControlledPaidRealUserDrafts && explicitOwnerApproval),
    official_gate_ready: Boolean(officialGate.readyForControlledPaidRealUserDrafts),
    owner_approved: explicitOwnerApproval,
    blockers: [
      ...(officialGate.blockers || []),
      ...(explicitOwnerApproval ? [] : ['Owner approval for real-user guided return entry has not been recorded.'])
    ]
  };
}

function saveGuidedJourneyEvent(journey, eventType, payload = {}, req = null) {
  const event = store.insert('guided_journey_events', {
    id: `gje_${uuidv4()}`,
    journey_id: journey.id,
    user_id: journey.user_id || '',
    event_type: eventType,
    question_id: safeDisplay(payload.question_id || '', 120),
    status: safeDisplay(payload.status || journey.status || '', 120),
    assistance_mode: safeDisplay(journey.assistance_mode || '', 60),
    ai_preference: safeDisplay(journey.ai_preference || '', 60)
  });
  store.addEvent(`guided_journey_${eventType}`, { journey_id: journey.id, question_id: event.question_id, status: event.status, assistance_mode: event.assistance_mode }, req);
  return event;
}

function sessionCookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', priority: 'high', maxAge: 30 * 24 * 60 * 60 * 1000 };
}

function issueSession(res, user, { authStage = 'complete', mfaVerified = false, mfaAt = '', maxAgeSeconds = 30 * 24 * 60 * 60 } = {}) {
  const sid = `sid_${uuidv4()}`;
  const now = new Date().toISOString();
  const token = jwt.sign({ sub: user.id, role: user.role || 'client', sid, auth_stage: authStage, mfa: Boolean(mfaVerified), mfa_at: mfaAt || (mfaVerified ? now : '') }, JWT_SECRET, { expiresIn: maxAgeSeconds });
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(), maxAge: maxAgeSeconds * 1000 });
  return { sid, auth_stage: authStage, mfa: Boolean(mfaVerified), mfa_at: mfaAt || (mfaVerified ? now : '') };
}

function getToken(req) {
  const header = String(req.headers.authorization || '');
  if (header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return req.cookies && req.cookies[SESSION_COOKIE];
}

function currentSession(req) {
  if (req && req.auth_session) return req.auth_session;
  const token = getToken(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.sid && store.find('session_revocations', (row) => row.session_id === decoded.sid && !row.deleted_at)) return null;
    if (req) req.auth_session = decoded;
    return decoded;
  } catch { return null; }
}

function currentUser(req) {
  const decoded = currentSession(req);
  if (!decoded) return null;
  const user = store.find('users', (u) => u.id === decoded.sub && !u.deleted_at) || null;
  if (req && user) req.auth_session = decoded;
  return user;
}

function sessionMfaComplete(req, user = currentUser(req)) {
  const session = currentSession(req);
  if (!user || !session) return false;
  return !mfa.mfaRequiredForUser(user) || (session.auth_stage === 'complete' && session.mfa === true);
}

function requireMfaSessionUser(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'Please sign in.' });
  req.user = user;
  next();
}

function requireRecentMfa(maxAgeMinutes = Number(process.env.MFA_STEP_UP_MINUTES || 15)) {
  return (req, res, next) => {
    const user = currentUser(req);
    if (!user) return res.status(401).json({ ok: false, error: 'Please sign in.' });
    if (!mfa.mfaRequiredForUser(user)) { req.user = user; return next(); }
    const session = currentSession(req) || {};
    const verifiedAt = Date.parse(session.mfa_at || 0);
    if (session.auth_stage !== 'complete' || session.mfa !== true || !verifiedAt || Date.now() - verifiedAt > maxAgeMinutes * 60000) {
      return res.status(401).json({ ok: false, error: 'Recent multi-factor authentication is required for this action.', mfa_required: true, step_up_required: true });
    }
    req.user = user;
    next();
  };
}

function publicUser(user = {}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name || '',
    role: user.role || 'client',
    staff_status: user.staff_status || '',
    language: user.language || 'English',
    referral_code: user.referral_code || '',
    referred_by_code: user.referred_by_code || '',
    email_verified: Boolean(user.email_verified),
    permissions: publicPermissions(user),
    created_at: user.created_at
  };
}

function requireUser(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'Please sign in.' });
  if (!sessionMfaComplete(req, user)) return res.status(401).json({ ok: false, error: 'Multi-factor authentication is required to continue.', mfa_required: true, enrollment_required: !mfa.publicMfaStatus(store, user).enrolled });
  req.user = user;
  next();
}

function isAdmin(user = {}) {
  const account = user || {};
  return ['admin', 'owner'].includes(String(account.role || '').toLowerCase());
}

function isStaff(user = {}) {
  const account = user || {};
  const role = String(account.role || '').toLowerCase();
  if (!['staff','admin','owner','professional','human_tax_specialist'].includes(role)) return false;
  if (isAdmin(user)) return true;
  return !account.staff_status || account.staff_status === 'active' || process.env.REQUIRE_STAFF_APPROVAL !== 'true';
}

function secureTokenEquals(left = '', right = '') {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requirePermission(permission) {
  return (req, res, next) => {
    const user = currentUser(req);
    if (!user || !hasPermission(user, permission)) return res.status(403).json({ ok: false, error: `Permission required: ${permission}` });
    req.user = user;
    next();
  };
}

function requireStaff(req, res, next) {
  if (hasAdminTokenQuery(req)) return res.status(400).json({ ok: false, error: 'Admin tokens are accepted only in the x-admin-token request header.' });
  const token = adminTokenFromHeader(req);
  if (ADMIN_TOKEN && secureTokenEquals(token, ADMIN_TOKEN)) {
    req.staff = { id: 'admin-token', role: 'admin', email: 'admin-token' };
    return next();
  }
  const user = currentUser(req);
  if (!user || !isStaff(user)) return res.status(401).json({ ok: false, error: 'Authorized staff access required.' });
  if (!sessionMfaComplete(req, user)) return res.status(401).json({ ok: false, error: 'Multi-factor authentication is required for staff and professional access.', mfa_required: true, enrollment_required: !mfa.publicMfaStatus(store, user).enrolled });
  req.staff = user;
  req.user = user;
  return next();
}

function actorCanAccessDocumentReviewCase(actor = {}, taxCase = {}) {
  const role = String(actor.role || '').toLowerCase();
  if (['owner', 'admin', 'staff', 'human_tax_specialist'].includes(role)) return true;
  if (role !== 'professional') return false;
  const professional = store.find('professionals', (item) => !item.deleted_at && String(item.email || '').toLowerCase() === String(actor.email || '').toLowerCase());
  return Boolean(professional && taxCase.assigned_professional_id && taxCase.assigned_professional_id === professional.id);
}

function adminGuard(req, res, next) {
  if (hasAdminTokenQuery(req)) return res.status(400).json({ ok: false, error: 'Admin tokens are accepted only in the x-admin-token request header.' });
  const user = currentUser(req);
  if (user && isAdmin(user)) {
    if (!sessionMfaComplete(req, user)) return res.status(401).json({ ok: false, error: 'Multi-factor authentication is required for owner or administrator access.', mfa_required: true, enrollment_required: !mfa.publicMfaStatus(store, user).enrolled });
    req.user = user;
    req.staff = user;
    return next();
  }
  if (!ADMIN_TOKEN) return res.status(500).json({ ok: false, error: 'ADMIN_TOKEN is not configured.' });
  if (!secureTokenEquals(adminTokenFromHeader(req), ADMIN_TOKEN)) return res.status(401).json({ ok: false, error: 'Owner or admin authorization required.' });
  req.staff = { id: 'admin-token', role: 'admin', email: 'admin-token' };
  return next();
}

// Pricing tiers are centralized in src/pricingCatalog.js so public pricing, payments, referrals, and staff quote guidance stay aligned.

function centsToDollars(cents = 0) { return `$${Math.round(Number(cents || 0) / 100)}`; }
function pricingTierForProduct(key = '') { return PRICING_TIERS[commercialTerms.normalizeServiceKey(key)] || null; }
function referralRewardCentsFor(productType, amountTotal = 0) {
  const tier = pricingTierForProduct(productType);
  if (!tier) return 0;
  const amount = Number(amountTotal || tier.publicPriceCents || 0);
  return amount >= 1000 ? Math.min(Number(tier.referralRewardCents || 0), amount) : 0;
}

function sameReferralCustomer(reward = {}, { referredUserId = '', caseId = '', email = '' } = {}) {
  const rewardEmail = String(reward.referred_email || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  return Boolean((referredUserId && reward.referred_user_id === referredUserId) || (caseId && reward.case_id === caseId) || (cleanEmail && rewardEmail && rewardEmail === cleanEmail));
}

function priorCreditedReferralRewardCents({ referrerCode = '', referredUserId = '', caseId = '', email = '', excludingPaymentId = '' } = {}) {
  const code = normalizeReferralCode(referrerCode);
  const activeStatuses = new Set(['pending','approved','paid','held','needs_review']);
  const rewards = store.list('referral_rewards', (r) => {
    if (!r || r.deleted_at) return false;
    if (excludingPaymentId && r.payment_id === excludingPaymentId) return false;
    if (normalizeReferralCode(r.referrer_code) !== code) return false;
    if (!activeStatuses.has(String(r.status || 'pending'))) return false;
    return sameReferralCustomer(r, { referredUserId, caseId, email });
  });
  return rewards.reduce((sum, reward) => sum + Number(reward.reward_amount_cents || 0), 0);
}

function createReferralRewardForPayment(payment = {}) {
  const caseItem = payment.case_id ? store.find('cases', (c) => c.id === payment.case_id) : null;
  const user = caseItem && caseItem.user_id ? store.find('users', (u) => u.id === caseItem.user_id) : null;
  const candidateCode = normalizeReferralCode((user && user.referred_by_code) || (caseItem && (caseItem.referral_code || caseItem.helper_code)) || payment.referral_code || '');
  if (!candidateCode) return null;
  const productType = payment.product_type || (caseItem && caseItem.selected_tier) || '';
  const tier = pricingTierForProduct(productType);
  const maxReward = referralRewardCentsFor(productType, payment.amount_total_cents || 0);
  if (!tier || !maxReward) return null;
  const referrer = findReferrerByCode(candidateCode);
  if (referrer && user && referrer.id === user.id) return null;
  const existing = store.find('referral_rewards', (r) => r.payment_id === payment.id && !r.deleted_at);
  if (existing) return existing;
  const prior = priorCreditedReferralRewardCents({ referrerCode: candidateCode, referredUserId: user ? user.id : '', caseId: payment.case_id || '', email: payment.email || (caseItem && caseItem.email) || '' });
  const delta = Math.max(0, maxReward - prior);
  return store.insert('referral_rewards', {
    id: `rw_${uuidv4()}`,
    status: delta > 0 ? (referrer ? 'pending' : 'needs_review') : 'covered_by_prior_reward',
    referrer_code: candidateCode,
    referrer_user_id: referrer && referrer.email ? referrer.id : '',
    referrer_email: referrer ? referrer.email : '',
    referred_user_id: user ? user.id : '',
    referred_email: payment.email || (caseItem && caseItem.email) || '',
    case_id: payment.case_id || '',
    payment_id: payment.id,
    product_type: productType,
    pricing_tier_key: tier.key,
    pricing_tier_label: tier.label,
    platform_service_amount_cents: payment.amount_total_cents || tier.publicPriceCents,
    maximum_eligible_reward_cents: maxReward,
    prior_credited_reward_cents: prior,
    reward_amount_cents: delta,
    upgrade_credit_cents: delta,
    no_stacking_rule: true,
    note: 'Referral reward is based on the highest eligible paid Justice Tax Solutions platform/professional-review service for this referred customer, minus any prior credited or paid reward. Taxes, penalties, interest, government payments, refunds, chargebacks, and separate third-party professional fees do not qualify.'
  });
}

function summarizeRewards(rewards = []) {
  const out = { entries: rewards.length, pendingCents: 0, approvedCents: 0, paidCents: 0, heldCents: 0, needsReviewCents: 0, deniedCents: 0, reversedCents: 0, coveredByPriorRewardCents: 0, totalEarnedCents: 0, totalLedgerCents: 0 };
  for (const reward of rewards) {
    const cents = Number(reward.reward_amount_cents || 0);
    out.totalLedgerCents += cents;
    const status = String(reward.status || 'pending');
    if (status === 'pending') { out.pendingCents += cents; out.totalEarnedCents += cents; }
    else if (status === 'approved') { out.approvedCents += cents; out.totalEarnedCents += cents; }
    else if (status === 'paid') { out.paidCents += cents; out.totalEarnedCents += cents; }
    else if (status === 'held') { out.heldCents += cents; out.totalEarnedCents += cents; }
    else if (status === 'needs_review') { out.needsReviewCents += cents; out.totalEarnedCents += cents; }
    else if (status === 'covered_by_prior_reward') out.coveredByPriorRewardCents += cents;
    else if (status === 'reversed' || status === 'refunded') out.reversedCents += cents;
    else out.deniedCents += cents;
  }
  out.rule = 'Highest eligible paid-service reward for the referred customer minus prior credited/paid rewards. Standard rewards do not automatically stack.';
  out.maxStandardRewardCents = 5000;
  return out;
}

function pricingLedger() {
  const schedule = buildPublicPricingSchedule();
  return {
    ok: true,
    version: APP_VERSION,
    ...schedule,
    platformBillingModel: professionalMembershipPricing.publicPricingModel(process.env),
    pricingTiers: schedule.publicTiers.map((tier) => ({ ...tier, legacy_reference_only: Number(tier.publicPriceCents || 0) > 0, current_platform_user_price_cents: 0 })),
    referralRule: 'Public-user platform access is free. Any future referral or membership incentive must apply only to an activated attorney or firm membership program and must be separately approved.',
    upgradeExamples: [
      { sequence: 'Free notice summary then optional $99 action-plan service', firstRewardCents: 0, upgradeCreditCents: 2500, totalRewardCents: 2500 },
      { sequence: 'Free supported self-service then optional $199 PTIN review', firstRewardCents: 0, upgradeCreditCents: 5000, totalRewardCents: 5000 },
      { sequence: '$199 PTIN review then $499 CPA-level gig-worker review', firstRewardCents: 5000, upgradeCreditCents: 0, totalRewardCents: 5000 }
    ]
  };
}

async function generateQrPngBuffer(text) {
  return QRCode.toBuffer(text, { type: 'png', width: 720, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#173B6D', light: '#FFFFFF' } });
}

async function generateReferralFlyerPdf({ code, startLink, partnerName = '' }) {
  const qrBuffer = await generateQrPngBuffer(startLink);
  const doc = new PDFDocument({ size: 'LETTER', margins: { top: 34, bottom: 34, left: 42, right: 42 } });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const navy = '#173B6D';
  const teal = '#2D9C8D';
  const ink = '#1F2937';
  const gray = '#5B6470';
  const light = '#F7FAFE';
  const border = '#D6E3F2';
  const flyerLogoPath = path.join(__dirname, 'public', 'marketing-logo.png');
  doc.rect(0, 0, doc.page.width, 18).fill(navy);
  if (fs.existsSync(flyerLogoPath)) {
    doc.image(flyerLogoPath, 42, 32, { fit: [265, 50] });
  } else {
    doc.fillColor(navy).font('Helvetica-Bold').fontSize(19).text('Justice Tax Solutions', 42, 36, { width: 220 });
    doc.fillColor(gray).font('Helvetica').fontSize(10.5).text('Tax help when you need more than software.', 42, 62, { width: 250 });
  }
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(16.5).text('Free tax start. Real help when you need it.', 305, 34, { width: 265, align: 'right', lineGap: 0 });
  doc.fillColor(gray).font('Helvetica').fontSize(9.5).text('Every U.S. customer can start free. Supported self-service stays free.', 305, 80, { width: 265, align: 'right', lineGap: 0.5 });

  const topY = 124;
  doc.roundedRect(42, topY, 300, 210, 12).lineWidth(1).strokeColor(border).fillAndStroke(light, border);
  doc.fillColor(navy).font('Helvetica-Bold').fontSize(18).text('English', 60, topY + 15);
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(15).text('Need a return, IRS form, notice review, or tax-pro help?', 60, topY + 43, { width: 260 });
  doc.fillColor(ink).font('Helvetica').fontSize(10.6)
    .text('Scan for one-question-at-a-time guidance and a free federal, state, and local starting path.', 60, topY + 83, { width: 260, lineGap: 1.2 })
    .text('Prepare supported returns and forms for $0. Prefer a person? Request a free consultation with a no-AI option. Paid work is explained first.', 60, topY + 116, { width: 260, lineGap: 1.2 })
    .text('No bait-and-switch pricing. We show what is free up front and preserve your work if you decline an optional upgrade.', 60, topY + 163, { width: 260, lineGap: 1.2 });

  doc.roundedRect(365, topY, 205, 210, 12).lineWidth(1).strokeColor(border).fillAndStroke('#FFFFFF', border);
  doc.image(qrBuffer, 397, topY + 16, { fit: [142, 142], align: 'center' });
  doc.roundedRect(385, topY + 164, 165, 26, 9).fill(teal);
  doc.fillColor('white').font('Helvetica-Bold').fontSize(11).text('SCAN TO START FREE', 385, topY + 172, { width: 165, align: 'center' });
  doc.fillColor(gray).font('Helvetica').fontSize(8.3).text('Guided start | No-AI option | Tax help', 372, topY + 195, { width: 190, align: 'center' });

  const bottomY = 370;
  doc.roundedRect(42, bottomY, 528, 268, 12).lineWidth(1).strokeColor(border).fillAndStroke(light, border);
  doc.fillColor(navy).font('Helvetica-Bold').fontSize(18).text('Español', 60, bottomY + 16);
  doc.fillColor(ink).font('Helvetica-Bold').fontSize(15).text('¿Necesita una declaración, un formulario, ayuda con una carta o revisión profesional?', 60, bottomY + 44, { width: 490 });
  doc.fillColor(ink).font('Helvetica').fontSize(10.8)
    .text('Escanee para recibir preguntas paso a paso y una ruta inicial federal, estatal y local gratis.', 60, bottomY + 83, { width: 490, lineGap: 1.2 })
    .text('Prepare declaraciones y formularios compatibles por $0. ¿Prefiere una persona? Solicite una consulta gratis con opción sin IA. El trabajo pagado se explica primero.', 60, bottomY + 116, { width: 490, lineGap: 1.2 })
    .text('Sin precios engañosos ni cambios sorpresivos. Mostramos lo que es gratis desde el principio y conservamos su trabajo si rechaza una mejora opcional.', 60, bottomY + 172, { width: 490, lineGap: 1.2 });
  doc.roundedRect(60, bottomY + 226, 492, 27, 10).fill(teal);
  doc.fillColor('white').font('Helvetica-Bold').fontSize(12).text('Escanee aquí para empezar gratis / Scan here to start free', 60, bottomY + 234, { width: 492, align: 'center' });

  doc.roundedRect(42, 648, 528, 24, 10).fill('#ECF7F5');
  doc.fillColor(navy).font('Helvetica-Bold').fontSize(11).text(`Community Partner / location code: ${code}${partnerName ? ` · ${partnerName}` : ''}`, 52, 655, { width: 508, align: 'center' });
  doc.fillColor(gray).font('Helvetica').fontSize(8.2).text('Justice Tax Solutions is independent and is not the IRS, a state or local tax agency, or a law firm. No refund, tax debt reduction, payment plan, penalty relief, audit result, filing acceptance, or government outcome is guaranteed. Preparation is not filing unless a separately verified filing path is shown.', 42, 678, { width: 528, align: 'center' });
  doc.end();
  return done;
}


function productionReadinessSummary() {
  const hasJwt = Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET !== 'dev-change-me-before-production');
  const hasAdmin = Boolean(ADMIN_TOKEN);
  const hasPublicUrl = Boolean(process.env.PUBLIC_BASE_URL);
  const storageStatus = store.status();
  const hasDb = Boolean(storageStatus.operational_postgres && String(process.env.PERSISTENCE_ADAPTER || '').toLowerCase() === 'postgres');
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  const hasDocumentKey = Boolean(process.env.DOCUMENT_ENCRYPTION_KEY || (process.env.JWT_SECRET && process.env.JWT_SECRET !== 'dev-change-me-before-production'));
  const hasSecureUploads = Boolean(process.env.SECURE_OBJECT_STORAGE_CONFIGURED === 'true' || hasDocumentKey);
  const hasOwnerEmail = Boolean(process.env.OWNER_EMAIL);
  const emailStatus = transactionalEmail.providerStatus(process.env);
  const freeServiceStatus = buildFreeServiceModel(process.env);
  let dependencyEvidence = null;
  try { dependencyEvidence = dependencyEvidenceSummary(); } catch (_error) {}
  const hasEmailProvider = Boolean(emailStatus.live_ready);
  const hasStaffApproval = Boolean(process.env.REQUIRE_STAFF_APPROVAL === 'true' || process.env.STAFF_SIGNUP_CODE);
  const checks = [
    { key: 'jwt_secret', label: 'Strong JWT/session secret configured', ok: hasJwt },
    { key: 'admin_token', label: 'Admin token configured', ok: hasAdmin },
    { key: 'public_base_url', label: 'Public base URL configured', ok: hasPublicUrl },
    { key: 'database', label: 'Operational managed PostgreSQL adapter configured', ok: hasDb, note: hasDb ? 'The PostgreSQL adapter initialized successfully and required migrations are current.' : 'The application is not running on the operational PostgreSQL adapter. A DATABASE_URL alone does not count.' },
    { key: 'document_encryption', label: 'Document encryption key configured', ok: hasDocumentKey, note: 'Encrypted local uploaded files are for development/pilot testing only; live sensitive uploads remain blocked unless database, private storage, malware, staff, calendar/session, security, and private-pilot operating gates are enabled.' },
    { key: 'secure_document_storage', label: 'Secure object storage/private bucket configured', ok: process.env.SECURE_OBJECT_STORAGE_CONFIGURED === 'true', note: 'Encrypted local storage is acceptable for development; live tax documents should use managed private object storage.' },
    { key: 'stripe', label: 'Stripe payments/webhooks configured', ok: hasStripe },
    { key: 'email_recovery', label: 'Authenticated transactional email configured and domain verified', ok: hasEmailProvider, note: emailStatus.live_ready ? `Provider: ${emailStatus.provider}.` : 'Configure a supported provider, EMAIL_FROM, and verified SPF/DKIM/DMARC domain state.' },
    { key: 'staff_permissions', label: 'Staff signup/approval controls configured', ok: hasStaffApproval },
    { key: 'owner_email', label: 'Owner/staff notification email configured', ok: hasOwnerEmail },
    { key: 'ai_vendors', label: 'At least one AI vendor configured', ok: configuredVendors().length > 0 },
    { key: 'ocr_provider', label: 'Approved OCR/document extraction provider configured', ok: Boolean(process.env.OCR_PROVIDER && process.env.OCR_PROVIDER !== 'disabled' && process.env.OCR_VENDOR_PRIVACY_APPROVED === 'true'), note: 'Native text extraction can handle text PDFs locally. Image-only documents require an approved OCR provider and privacy review before production use.' },
    { key: 'official_form_library', label: 'Official IRS PDF library and New York official-source registry available', ok: true, note: 'The IRS PDFs captured in the package remain separately gated. The 2025 New York source registry validates official tax.ny.gov/nyc.gov sources, but source registration or PDF capture does not release a workflow.' },
    { key: 'free_self_service_release', label: 'Free self-service policy and individually released lanes approved', ok: Boolean(freeServiceStatus.live_release_state.policy_enabled && freeServiceStatus.live_release_state.owner_approved), note: freeServiceStatus.live_completion_message },
    { key: 'dependency_evidence', label: 'Packaged dependency provenance and CycloneDX SBOM available', ok: Boolean(dependencyEvidence && dependencyEvidence.sbom && dependencyEvidence.npm_audit), note: dependencyEvidence ? `CycloneDX ${dependencyEvidence.sbom.spec_version}; ${dependencyEvidence.component_count} components; audit snapshot: ${dependencyEvidence.npm_audit.status}.` : 'Dependency evidence is missing or unreadable.' }
  ];
  return {
    ready_for_sensitive_tax_documents: buildSensitiveUploadPolicy().accept_live_sensitive_documents,
    checks,
    role_permissions: ROLE_PERMISSIONS,
    reviewer_compliance_requirements: PREPARER_COMPLIANCE_REQUIREMENTS,
    warning: 'v0.1.101 preserves the mature visual system, controlled 2025 tax lanes, and 101-profile neutral public directory, explicit professional-firm relationships, Phase One regional facets, and protected professional-profile operations with fail-closed evidence, source-review, credential-review, approved-draft, recent-MFA, and separate owner-approval gates. Seeded profiles remain unclaimed and unranked. Real identifiers, sensitive claim documents, automatic publication, automatic inquiry routing, subscriptions, state completion, e-file, live sensitive information, and agency submission remain disabled until their separate requirements are completed.'
  };
}

function publicCaseSummary(taxCase = {}) {
  return {
    id: taxCase.id,
    created_at: taxCase.created_at,
    status: taxCase.status,
    pathway: taxCase.pathway,
    selected_tier: taxCase.selected_tier,
    assistance_mode: taxCase.assistance_mode || 'guided',
    ai_preference: taxCase.ai_preference || '',
    human_only_requested: Boolean(taxCase.human_only_requested),
    ai_case_analysis_allowed: Boolean(taxCase.ai_case_analysis_allowed),
    guided_journey_id: taxCase.guided_journey_id || '',
    guided_tax_map: taxCase.guided_tax_map || [],
    guided_summary: taxCase.guided_summary || null,
    preparation_status: taxCase.preparation_status || '',
    risk_level: taxCase.risk_level,
    risk_score: taxCase.risk_score,
    agency: taxCase.agency,
    flags: taxCase.flags || [],
    missing_items: taxCase.missing_items || [],
    recommended_next_steps: taxCase.recommended_next_steps || [],
    review_gate: taxCase.review_gate,
    review_plan: taxCase.review_plan || null,
    payment_status: taxCase.payment_status || '',
    release_status: taxCase.release_status || '',
    assigned_professional_id: taxCase.assigned_professional_id || '',
    ai_summary: taxCase.ai_summary,
    referral_code: taxCase.referral_code || '',
    document_count: taxCase.document_count || 0,
    documents: taxCase.documents || [],
    document_readiness_score: taxCase.document_readiness_score || 0,
    extraction_summary: taxCase.extraction_summary || null,
    field_fill_plan: taxCase.field_fill_plan || null,
    document_binder: taxCase.document_binder || [],
    action_plan: taxCase.action_plan || null,
    client_readiness: taxCase.client_readiness || null,
    client_journey: taxCase.client_journey || null,
    service_fit: taxCase.service_fit || null,
    intake_quality_gate: taxCase.intake_quality_gate || null,
    next_questions: taxCase.next_questions || [],
    consent_status: taxCase.consent_status || '',
    upload_mode: taxCase.upload_mode || '',
    upload_policy_status: taxCase.upload_policy_status || '',
    customer_status_copy: taxCase.customer_status_copy || buildCustomerStatusCopy(taxCase),
    unified_start_result: taxCase.unified_start_result || null,
    intake_summary_type: taxCase.intake_summary_type || '',
    free_truth_check_confirmed: Boolean(taxCase.free_truth_check_confirmed),
    initial_amendment_screening_free: Boolean(taxCase.initial_amendment_screening_free),
    free_service_version: taxCase.free_service_version || '',
    free_eligibility: taxCase.free_eligibility || null,
    free_service_status: taxCase.free_service_status || '',
    free_work_preserved: taxCase.free_work_preserved !== false,
    state_local_free_treatment: taxCase.state_local_free_treatment || '',
    staff_tax_intake_record: taxCase.staff_tax_intake_record || null,
    save_resume_status: taxCase.save_resume_status || '',
    last_progress_save_id: taxCase.last_progress_save_id || '',
    last_progress_saved_at: taxCase.last_progress_saved_at || '',
    last_progress_section: taxCase.last_progress_section || '',
    progress_percent: Number(taxCase.progress_percent || 0)
  };
}


function userCanAccessCase(user = {}, taxCase = {}) {
  if (!user || !taxCase) return false;
  if (isStaff(user)) return true;
  const email = String(user.email || '').toLowerCase();
  return Boolean((taxCase.user_id && taxCase.user_id === user.id) || (email && String(taxCase.email || '').toLowerCase() === email));
}

function summarizeCaseExtraction(documents = []) {
  const docs = Array.isArray(documents) ? documents : [];
  const scores = docs.map((d) => Number((d.extraction_profile && d.extraction_profile.extraction_confidence_score) || d.extraction_confidence_score || 0));
  const fields = docs.flatMap((d) => (d.extraction_profile && d.extraction_profile.extracted_fields) || d.extracted_fields || []);
  return {
    document_count: docs.length,
    extracted_documents: docs.filter((d) => ['extracted','extracted_partial'].includes(String((d.extraction_profile && d.extraction_profile.extraction_status) || d.extraction_status || ''))).length,
    ocr_required_count: docs.filter((d) => Boolean((d.extraction_profile && d.extraction_profile.ocr_required) || d.ocr_required)).length,
    average_confidence_score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    extracted_field_count: fields.length,
    fields_needing_verification: fields.filter((f) => !['verified','rejected','professional_override'].includes(String(f.status || ''))).length,
    rule: 'Extracted fields are source-linked suggestions only and must be verified before filing, signing, payment-plan advice, or agency response.'
  };
}

app.get('/api/v20/live-readiness', (req, res) => {
  res.json({ ok: true, readiness: publicV20Readiness({ version: APP_VERSION, env: process.env }) });
});

app.get('/api/v20/owner-readiness', adminGuard, (req, res) => {
  res.json({ ok: true, readiness: buildV20LiveReadiness({ version: APP_VERSION, env: process.env }) });
});

app.get('/api/v22/control-plane', (req, res) => {
  res.json({ ok: true, control_plane: publicV22ControlPlane({ version: APP_VERSION, env: process.env }) });
});

app.get('/api/v22/owner-control-plane', adminGuard, (req, res) => {
  res.json({ ok: true, control_plane: buildV22ControlPlane({ version: APP_VERSION, env: process.env }) });
});


app.get('/api/v22/activation-readiness', (req, res) => {
  res.json({ ok: true, activation_readiness: publicActivationReadiness({ version: APP_VERSION, env: process.env, language: req.query.language, audience: req.query.audience }) });
});

app.get('/api/v22/owner-activation-readiness', adminGuard, (req, res) => {
  res.json({ ok: true, activation_readiness: buildActivationReadiness({ version: APP_VERSION, env: process.env, language: req.query.language, audience: req.query.audience }) });
});

app.get('/api/v22/release-gates', (req, res) => {
  const plane = publicV22ControlPlane({ version: APP_VERSION, env: process.env });
  res.json({ ok: true, version: APP_VERSION, overall_state: plane.overallState, gates: plane.gates });
});

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    app: 'Justice Tax Solutions',
    version: APP_VERSION,
    focus: 'adaptive guided tax questions, free self-service starts, human-first and no-AI consultation choices, personal and business returns, prior-return review, tax notices, and protected document assistance',
    storage: store.storageSummary(),
    ai_vendors_configured: configuredVendors(),
    io_reference_adapted: true,
    production_readiness: productionReadinessSummary(),
    production_config_stage: buildProductionConfigReport({ store, configuredVendors: configuredVendors() }).stage,
    v20_live_readiness: publicV20Readiness({ version: APP_VERSION, env: process.env }),
    v22_control_plane: publicV22ControlPlane({ version: APP_VERSION, env: process.env }),
    v22_activation_readiness: publicActivationReadiness({ version: APP_VERSION, env: process.env }),
    sensitive_upload_policy: buildSensitiveUploadPolicy(),
    time: new Date().toISOString()
  });
});

app.get('/api/platform/brand-system', (req, res) => {
  res.json({ ok: true, brand: BRAND_SYSTEM });
});

app.get('/api/platform/ux-polish-audit', (req, res) => {
  res.json({ ok: true, audit: UX_POLISH_AUDIT });
});

app.get('/api/platform/customer-experience', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, customer_experience: buildCustomerExperienceReport({ store, version: APP_VERSION }) });
});

app.get('/api/platform/prelaunch-quality-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: prelaunchQualityChecklist() });
});

app.get('/api/platform/what-needs-improvement', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: IMPROVEMENT_AUDIT, founder_next_actions: buildFounderNextActions({ store }), live_pilot_gate: buildLivePilotGate({ store }) });
});

app.get('/api/platform/founder-next-actions', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, actions: buildFounderNextActions({ store }) });
});

app.get('/api/platform/live-pilot-gate', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, gate: buildLivePilotGate({ store }) });
});

app.get('/api/platform/security-plan-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, security_plan: buildSecurityPlanReport({ store }) });
});

app.get('/api/platform/email-template-inventory', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, email_templates: buildEmailTemplateInventory() });
});

app.get('/api/platform/production-config', (req, res) => {
  const production_config = buildProductionConfigReport({ store, configuredVendors: configuredVendors() });
  res.json({ ok: true, version: APP_VERSION, production_config, production_security: buildProductionSecurityReadiness({ store }) });
});

app.get('/api/platform/production-security-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildProductionSecurityReadiness({ store }) });
});

app.get('/api/platform/sensitive-data-handling-runbook', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, runbook: buildSensitiveDataHandlingRunbook() });
});

app.get('/api/platform/access-control-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildAccessControlAudit({ store }) });
});

app.get('/api/platform/security-launch-blockers', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, blockers: buildSecurityLaunchBlockers({ store }) });
});

app.get('/api/staff/security-go-live-checklist', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: buildStaffSecurityGoLiveChecklist({ store }) });
});

app.post('/api/staff/production-security/:statusKey', requireStaff, (req, res) => {
  const statusKey = safeDisplay(req.params.statusKey, 100);
  const status = ['not_started','in_progress','complete','blocked','deferred'].includes(String(req.body.status || '')) ? req.body.status : 'in_progress';
  const event = store.insert('production_security_events', {
    id: `psec_${uuidv4()}`,
    status_key: statusKey,
    status,
    note: safeDisplay(req.body.note || '', 1200),
    actor_user_id: req.staff ? req.staff.id : '',
    actor_email: req.staff ? req.staff.email : '',
    completed_at: status === 'complete' ? new Date().toISOString() : ''
  });
  store.addEvent('production_security_status_recorded', { status_key: statusKey, status }, req);
  res.json({ ok: true, version: APP_VERSION, event, checklist: buildStaffSecurityGoLiveChecklist({ store }) });
});

app.get('/api/platform/sensitive-upload-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: buildSensitiveUploadPolicy() });
});

app.get('/api/platform/storage-adapters', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, current_policy: buildSensitiveUploadPolicy(), storage_adapters: STORAGE_PROVIDERS });
});

app.get('/api/platform/malware-scan-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, current_policy: buildSensitiveUploadPolicy(), malware_scan_providers: MALWARE_SCAN_PROVIDERS });
});

app.get('/api/platform/transactional-email-templates', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, provider: emailProviderStatus(), templates: EMAIL_TEMPLATES, rule: 'Email subjects and bodies should avoid sensitive taxpayer facts. Direct clients to sign in to view details.' });
});

app.get('/api/platform/render-deployment-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: renderChecklistStatus(), source: RENDER_DEPLOYMENT_CHECKLIST, note: 'Use this before deploying to GitHub + Render. Keep live flags false until blockers pass.' });
});

app.get('/api/platform/database-adapters', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, database: databaseAdapterStatus(), adapters: DATABASE_ADAPTERS });
});

app.get('/api/platform/storage-provider-adapter', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, storage: storageAdapterStatus(), adapter_interface: STORAGE_ADAPTER_INTERFACE });
});

app.get('/api/platform/malware-quarantine-workflow', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, workflow: MALWARE_QUARANTINE_WORKFLOW, providers: MALWARE_SCAN_PROVIDERS });
});

app.get('/api/platform/staff-approval-mfa-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, status: staffApprovalMfaStatus(store), policy: STAFF_APPROVAL_MFA_POLICY });
});

app.get('/api/platform/pilot-stage-gates', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, gates: pilotStageGateReport({ store, configuredVendors: configuredVendors() }), stages: PILOT_STAGE_GATES });
});

app.get('/api/platform/transactional-email-delivery-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, email_provider: emailProviderStatus(), policy: TRANSACTIONAL_EMAIL_DELIVERY_POLICY, templates: EMAIL_TEMPLATES });
});

app.get('/api/platform/upload-safety-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: buildUploadSafetyGuide(buildSensitiveUploadPolicy()) });
});


app.get('/api/platform/document-intelligence-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: documentPipelineReadiness(), ai_provider_readiness: aiDocumentReadiness() });
});

app.post('/api/internal/malware-scan/callback', async (req, res) => {
  const payload = req.body || {};
  const signature = String(req.headers['x-jts-scan-signature'] || '');
  const timestamp = String(req.headers['x-jts-scan-timestamp'] || '');
  if (!verifyScannerCallback(payload, signature, timestamp, process.env)) return res.status(401).json({ ok: false, error: 'Invalid, missing, or expired malware-scan callback signature.' });
  const document = store.getDocument(String(payload.document_id || ''));
  if (!document) return res.status(404).json({ ok: false, error: 'Document not found.' });
  if (!payload.sha256 || String(payload.sha256).toLowerCase() !== String(document.sha256 || '').toLowerCase()) {
    return res.status(409).json({ ok: false, error: 'Malware-scan callback checksum does not match the quarantined document.' });
  }
  const status = String(payload.status || '').toLowerCase();
  if (!['clean', 'infected', 'error'].includes(status)) return res.status(400).json({ ok: false, error: 'Callback status must be clean, infected, or error.' });
  const normalizedExistingStatus = String(document.malware_scan_status || '').toLowerCase();
  if ((status === 'clean' && normalizedExistingStatus === 'clean') || (status === 'infected' && normalizedExistingStatus === 'infected')) {
    return res.json({ ok: true, document: safeDocumentSummary(document), processing_resumed: false, idempotent_replay: true });
  }
  let updated = store.update('documents', document.id, {
    malware_scan_status: status === 'clean' ? 'clean' : (status === 'infected' ? 'infected' : 'scan_error'),
    malware_scan_provider: safeDisplay(payload.provider || document.malware_scan_provider || 'cloud-native', 80),
    malware_signature: status === 'infected' ? safeDisplay(payload.signature || 'malware_detected', 180) : '',
    malware_scanned_at: new Date().toISOString(),
    quarantine_status: status === 'clean' ? 'clean_ready_for_release' : (status === 'infected' ? 'rejected' : 'blocked_scanner_error'),
    document_state: status === 'clean' ? 'clean' : (status === 'infected' ? 'security_rejected' : 'scan_pending'),
    staff_access_allowed: status === 'clean'
  }) || document;
  store.insert('storage_scan_events', {
    id: `scan_${uuidv4()}`,
    case_id: document.case_id,
    document_id: document.id,
    original_name: document.original_name,
    size_bytes: document.size_bytes,
    mime_type: document.mime_type,
    scan_status: status,
    scan_provider: payload.provider || document.malware_scan_provider || 'cloud-native',
    sha256: document.sha256,
    signature: payload.signature || '',
    upload_mode: document.upload_mode || '',
    note: 'Authenticated asynchronous malware scan result.'
  });
  if (status === 'infected') {
    updated = await privateObjectStorage.rejectObject(updated, `Malware detected: ${payload.signature || 'unknown signature'}`);
    store.addEvent('document_malware_rejected', { case_id: updated.case_id, document_id: updated.id, provider: updated.malware_scan_provider }, req);
    return res.json({ ok: true, document: safeDocumentSummary(updated), processing_resumed: false });
  }
  if (status === 'clean') {
    try {
      const processed = await resumeDocumentProcessing(updated.id);
      store.addEvent('document_processing_resumed_after_clean_scan', { case_id: updated.case_id, document_id: updated.id }, req);
      return res.json({ ok: true, document: safeDocumentSummary(processed.document), processing_resumed: true });
    } catch (error) {
      store.addEvent('document_processing_resume_error', { case_id: updated.case_id, document_id: updated.id, message: error.message }, req);
      return res.status(500).json({ ok: false, error: error.message, document: safeDocumentSummary(updated) });
    }
  }
  return res.json({ ok: true, document: safeDocumentSummary(updated), processing_resumed: false });
});

app.get('/api/cases/:caseId/document-intelligence', requireUser, (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!taxCase || (!isStaff(req.user) && (!taxCase.user_id || taxCase.user_id !== req.user.id))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const documents = store.list('documents', (item) => item.case_id === taxCase.id && !item.deleted_at).map(safeDocumentSummary);
  res.json({ ok: true, case: publicCaseSummary(taxCase), documents, filing_or_submission_status: 'not_submitted' });
});

app.get('/api/cases/:caseId/documents/:documentId/customer-summary', requireUser, (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!taxCase || (!isStaff(req.user) && (!taxCase.user_id || taxCase.user_id !== req.user.id))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const summary = customerSummary(req.params.documentId, taxCase.id);
  if (!summary) return res.status(404).json({ ok: false, error: 'No reviewed document summary has been released yet.' });
  store.logAccess('customer_document_summary_viewed', { case_id: taxCase.id, document_id: req.params.documentId, actor_user_id: req.user.id }, req);
  res.json({ ok: true, case: publicCaseSummary(taxCase), ...summary });
});

app.get('/api/staff/cases/:caseId/document-intelligence', requireStaff, (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  const actor = req.user || req.staff || {};
  if (!taxCase || !actorCanAccessDocumentReviewCase(actor, taxCase)) return res.status(404).json({ ok: false, error: 'Case not found or not assigned to this reviewer.' });
  const documents = store.list('documents', (item) => item.case_id === taxCase.id && !item.deleted_at).map((document) => analysisForReview(document.id)).filter(Boolean);
  store.logAccess('staff_document_intelligence_viewed', { case_id: taxCase.id, actor_user_id: actor.id || '', actor_role: actor.role || '' }, req);
  res.json({ ok: true, case: publicCaseSummary(taxCase), documents, token_vaults_exposed: false, filing_or_submission_status: 'not_submitted' });
});

app.post('/api/staff/cases/:caseId/documents/:documentId/process', requireStaff, async (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  const actor = req.user || req.staff || {};
  if (!taxCase || !actorCanAccessDocumentReviewCase(actor, taxCase)) return res.status(404).json({ ok: false, error: 'Case not found or not assigned to this reviewer.' });
  const document = store.getDocument(req.params.documentId);
  if (!document || document.case_id !== taxCase.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  try {
    const processed = await resumeDocumentProcessing(document.id, { taxCase });
    store.addEvent('staff_document_processing_requested', { case_id: taxCase.id, document_id: document.id, actor_role: actor.role || '' }, req);
    res.json({ ok: true, document: safeDocumentSummary(processed.document), review_data: analysisForReview(document.id) });
  } catch (error) {
    res.status(409).json({ ok: false, error: error.message, document: safeDocumentSummary(document) });
  }
});

app.post('/api/staff/cases/:caseId/documents/:documentId/review', requireStaff, async (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  const actor = req.user || req.staff || {};
  if (!taxCase || !actorCanAccessDocumentReviewCase(actor, taxCase)) return res.status(404).json({ ok: false, error: 'Case not found or not assigned to this reviewer.' });
  const document = store.getDocument(req.params.documentId);
  if (!document || document.case_id !== taxCase.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  try {
    const result = reviewDocumentAnalysis(document.id, {
      actor,
      decision: String((req.body || {}).decision || ''),
      corrections: (req.body || {}).corrections || {},
      notes: (req.body || {}).notes || ''
    });
    const decision = String((req.body || {}).decision || '');
    store.addEvent('document_intelligence_review_completed', { case_id: taxCase.id, document_id: document.id, decision, actor_role: actor.role || '' }, req);
    const templateKey = ['corrections_requested','needs_correction','request_corrections'].includes(decision) ? 'correction_requested' : 'professional_review_complete';
    await sendCaseTransactionalEmail(taxCase, templateKey, `/dashboard.html?case=${encodeURIComponent(taxCase.id)}`, req, { document_id: document.id, decision });
    res.json({ ok: true, result, document: safeDocumentSummary(store.getDocument(document.id)) });
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.post('/api/staff/cases/:caseId/documents/:documentId/release-summary', requireStaff, async (req, res) => {
  const taxCase = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  const actor = req.user || req.staff || {};
  if (!taxCase || !actorCanAccessDocumentReviewCase(actor, taxCase)) return res.status(404).json({ ok: false, error: 'Case not found or not assigned to this reviewer.' });
  const document = store.getDocument(req.params.documentId);
  if (!document || document.case_id !== taxCase.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  try {
    const summary = releaseCustomerSummary(document.id, { actor });
    store.addEvent('customer_document_summary_released', { case_id: taxCase.id, document_id: document.id, summary_id: summary.id, actor_role: actor.role || '' }, req);
    await sendCaseTransactionalEmail(taxCase, 'professional_review_complete', `/dashboard.html?case=${encodeURIComponent(taxCase.id)}`, req, { document_id: document.id, summary_id: summary.id, released: true });
    res.json({ ok: true, summary, document: safeDocumentSummary(store.getDocument(document.id)) });
  } catch (error) {
    res.status(409).json({ ok: false, error: error.message });
  }
});

app.get('/api/platform/launch-stage-checklist', (req, res) => {
  const productionReadiness = productionReadinessSummary();
  const liveReadiness = buildLiveReadiness({ store, configuredVendors: configuredVendors() });
  const productionConfig = buildProductionConfigReport({ store, configuredVendors: configuredVendors() });
  res.json({ ok: true, version: APP_VERSION, checklist: buildLaunchStageChecklist({ store, productionReadiness, liveReadiness, productionConfig, policy: buildSensitiveUploadPolicy() }) });
});

app.get('/api/platform/referral-partner-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: buildReferralPartnerGuide({ store }), pricing: pricingLedger() });
});

app.get('/api/platform/demo-data-preview', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, demo: buildDemoDataPreview() });
});

app.get('/api/tax/official-form-readiness-matrix', (req, res) => {
  const storage = store.storageSummary();
  res.json({
    ok: true,
    version: APP_VERSION,
    engine_version: OFFICIAL_IRS_WORKSPACE_VERSION,
    matrix: buildComprehensiveOfficialIrsReadinessMatrix(process.env, storage),
    legacy_matrix: buildOfficialFormReadinessMatrix({ store })
  });
});

app.get('/api/tax/official-irs-forms/catalog', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, engine_version: OFFICIAL_IRS_WORKSPACE_VERSION, catalog: buildOfficialIrsCatalog() });
});

app.get('/api/tax/official-irs-forms/controlled-paid-pilot-status', (req, res) => {
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  res.json({
    ok: true,
    version: APP_VERSION,
    ready_for_controlled_paid_real_user_drafts: gate.readyForControlledPaidRealUserDrafts,
    scope_when_ready: gate.scopeWhenReady,
    render_note: gate.renderNote,
    public_blocker_count: gate.blockers.length
  });
});

app.get('/api/tax/official-irs-forms/:formKey/guided-schema', requireUser, (req, res) => {
  const schema = buildOfficialIrsGuidedSchema(req.params.formKey, { includeTechnical: false, includeBlocked: false });
  if (!schema) return res.status(404).json({ ok: false, error: 'Official IRS form not found.' });
  return res.json({ ok: true, version: APP_VERSION, schema });
});

app.post('/api/tax/official-irs-forms/:formKey/validate', requireUser, (req, res) => {
  const body = req.body || {};
  const sampleMode = body.sample_mode === true || body.sample_mode === 'true';
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  const allowSensitive = !sampleMode && gate.readyForControlledPaidRealUserDrafts;
  const validation = validateOfficialIrsAnswers(req.params.formKey, body.answers || {}, { allowSensitive, allowPreparerFields: false });
  return res.status(validation.ok ? 200 : 400).json({
    ok: validation.ok,
    version: APP_VERSION,
    validation,
    real_user_gate_ready: gate.readyForControlledPaidRealUserDrafts,
    sample_mode: sampleMode
  });
});

function officialIrsCase(req, res) {
  const taxCase = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!taxCase || !userCanAccessCase(req.user, taxCase)) {
    res.status(404).json({ ok: false, error: 'Case not found.' });
    return null;
  }
  return taxCase;
}

app.get('/api/cases/:id/official-irs-forms/:formKey/session', requireUser, (req, res) => {
  const taxCase = officialIrsCase(req, res);
  if (!taxCase) return;
  const session = store.find('official_form_sessions', (item) => item.case_id === taxCase.id && item.form_key === req.params.formKey && !item.deleted_at);
  if (!session) return res.json({ ok: true, version: APP_VERSION, session: null });
  try {
    const answers = store.openSensitiveJson(session.secure_payload || {});
    return res.json({
      ok: true,
      version: APP_VERSION,
      session: {
        id: session.id,
        case_id: session.case_id,
        form_key: session.form_key,
        form_number: session.form_number,
        language: session.language,
        status: session.status,
        sample_mode: Boolean(session.sample_mode),
        answer_count: session.answer_count,
        updated_at: session.updated_at,
        answers
      }
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: 'The encrypted form session could not be opened safely.' });
  }
});

app.post('/api/cases/:id/official-irs-forms/:formKey/session', requireUser, (req, res) => {
  const taxCase = officialIrsCase(req, res);
  if (!taxCase) return;
  const body = req.body || {};
  const sampleMode = body.sample_mode === true || body.sample_mode === 'true';
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  if (!sampleMode && !gate.readyForControlledPaidRealUserDrafts) {
    return res.status(503).json({ ok: false, error: 'Real taxpayer form entry remains blocked until the controlled paid-pilot security and review gates pass.', blockers: gate.blockers });
  }
  const validation = validateOfficialIrsAnswers(req.params.formKey, body.answers || {}, { allowSensitive: !sampleMode, allowPreparerFields: false });
  if (!validation.ok) return res.status(400).json({ ok: false, validation });
  const securePayload = store.sealSensitiveJson(validation.accepted);
  const existing = store.find('official_form_sessions', (item) => item.case_id === taxCase.id && item.form_key === req.params.formKey && !item.deleted_at);
  const payload = {
    case_id: taxCase.id,
    user_id: req.user.id,
    form_key: validation.form.key,
    form_number: validation.form.formNumber,
    language: validation.form.language,
    status: 'saved_for_review',
    sample_mode: sampleMode,
    answer_count: validation.acceptedCount,
    rejected_count: validation.rejectedCount,
    secure_payload: securePayload,
    professional_review_required: true,
    not_filed: true
  };
  const session = existing ? store.update('official_form_sessions', existing.id, payload) : store.insert('official_form_sessions', payload);
  store.addEvent('official_irs_form_session_saved', { case_id: taxCase.id, form_key: validation.form.key, answer_count: validation.acceptedCount, sample_mode: sampleMode }, req);
  return res.json({ ok: true, version: APP_VERSION, session: { id: session.id, form_key: session.form_key, form_number: session.form_number, status: session.status, sample_mode: session.sample_mode, answer_count: session.answer_count, updated_at: session.updated_at }, validation: { warnings: validation.warnings, rejected: validation.rejected } });
});

app.post('/api/cases/:id/official-irs-forms/:formKey/draft-pdf', requireUser, async (req, res) => {
  const taxCase = officialIrsCase(req, res);
  if (!taxCase) return;
  const body = req.body || {};
  const sampleMode = body.sample_mode === true || body.sample_mode === 'true';
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  if (!sampleMode && !gate.readyForControlledPaidRealUserDrafts) {
    return res.status(503).json({ ok: false, error: 'Real taxpayer draft generation remains blocked until the controlled paid-pilot security and review gates pass.', blockers: gate.blockers });
  }
  try {
    const answers = body.use_safe_sample === true ? buildOfficialIrsSafeSampleAnswers(req.params.formKey, { maxFields: 30 }) : (body.answers || {});
    const result = await createOfficialIrsDraftPdfBuffer(req.params.formKey, answers, { allowSensitive: !sampleMode || body.use_safe_sample === true, allowPreparerFields: false });
    let artifact = store.insert('official_form_draft_artifacts', {
      case_id: taxCase.id,
      user_id: req.user.id,
      form_key: result.form.key,
      form_number: result.form.formNumber,
      language: result.form.language,
      status: 'review_copy_generated_not_filed',
      sample_mode: sampleMode || body.use_safe_sample === true,
      sha256: result.sha256,
      byte_length: result.buffer.length,
      written_field_count: result.writtenCount,
      write_failure_count: result.writeFailureCount,
      professional_review_required: true,
      professional_review_status: 'not_reviewed',
      owner_release_status: 'not_released',
      signature_fields_blank: true,
      government_fields_blank: true,
      not_filed: true,
      filing_status: 'not_submitted'
    });
    const safeName = String(result.form.formNumber || 'irs-form').replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
    const storedDocument = store.saveGeneratedDocument(taxCase.id, {
      buffer: result.buffer,
      originalname: `justice-tax-solutions-${safeName}-review-draft-not-filed.pdf`,
      mimetype: 'application/pdf',
      documentType: 'official_irs_review_draft_not_filed',
      sourceArtifactId: artifact.id
    });
    artifact = store.update('official_form_draft_artifacts', artifact.id, { document_id: storedDocument.id, encrypted_storage_status: 'stored_encrypted' }) || artifact;
    store.addEvent('official_irs_review_draft_generated', { case_id: taxCase.id, form_key: result.form.key, artifact_id: artifact.id, document_id: storedDocument.id, sample_mode: artifact.sample_mode, written_field_count: result.writtenCount }, req);
    await sendCaseTransactionalEmail(taxCase, 'draft_ready', `/official-irs-form-preparation.html?case=${encodeURIComponent(taxCase.id)}&form=${encodeURIComponent(result.form.key)}`, req, { artifact_id: artifact.id, form_key: result.form.key, sample_mode: artifact.sample_mode });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-${safeName}-review-draft-not-filed.pdf"`);
    res.setHeader('X-JTS-Draft-Sha256', result.sha256);
    res.setHeader('X-JTS-Artifact-Id', artifact.id);
    res.setHeader('X-JTS-Document-Id', storedDocument.id);
    return res.send(result.buffer);
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/staff/official-irs-forms/:formKey/guided-schema', requireStaff, (req, res) => {
  const schema = buildOfficialIrsGuidedSchema(req.params.formKey, { includeTechnical: true, includeBlocked: req.query.include_blocked === 'true' });
  if (!schema) return res.status(404).json({ ok: false, error: 'Official IRS form not found.' });
  return res.json({ ok: true, version: APP_VERSION, schema });
});

app.post('/api/staff/official-irs-forms/:formKey/draft-pdf', requireStaff, async (req, res) => {
  const body = req.body || {};
  const sampleMode = body.sample_mode === true || body.sample_mode === 'true' || body.use_safe_sample === true;
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  if (!sampleMode && !gate.readyForControlledPaidRealUserDrafts) {
    return res.status(503).json({ ok: false, error: 'Real taxpayer draft generation remains blocked until the controlled paid-pilot gates pass.', blockers: gate.blockers });
  }
  const actor = req.user || req.staff || {};
  const allowPreparerFields = ['professional', 'admin', 'owner'].includes(String(actor.role || '').toLowerCase()) && body.include_preparer_fields === true;
  try {
    const answers = body.use_safe_sample === true ? buildOfficialIrsSafeSampleAnswers(req.params.formKey, { maxFields: 30 }) : (body.answers || {});
    const result = await createOfficialIrsDraftPdfBuffer(req.params.formKey, answers, { allowSensitive: !sampleMode || body.use_safe_sample === true, allowPreparerFields });
    const safeName = String(result.form.formNumber || 'irs-form').replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
    let artifact = null;
    let storedDocument = null;
    const linkedCase = body.case_id ? store.find('cases', (item) => item.id === body.case_id && !item.deleted_at) : null;
    if (linkedCase) {
      artifact = store.insert('official_form_draft_artifacts', {
        case_id: linkedCase.id,
        user_id: linkedCase.user_id || '',
        generated_by_user_id: actor.id || '',
        form_key: result.form.key,
        form_number: result.form.formNumber,
        language: result.form.language,
        status: 'staff_review_copy_generated_not_filed',
        sample_mode: sampleMode,
        sha256: result.sha256,
        byte_length: result.buffer.length,
        written_field_count: result.writtenCount,
        write_failure_count: result.writeFailureCount,
        professional_review_required: true,
        professional_review_status: 'not_reviewed',
        owner_release_status: 'not_released',
        signature_fields_blank: true,
        government_fields_blank: true,
        not_filed: true,
        filing_status: 'not_submitted'
      });
      storedDocument = store.saveGeneratedDocument(linkedCase.id, {
        buffer: result.buffer,
        originalname: `justice-tax-solutions-${safeName}-staff-review-draft-not-filed.pdf`,
        mimetype: 'application/pdf',
        documentType: 'official_irs_staff_review_draft_not_filed',
        sourceArtifactId: artifact.id
      });
      artifact = store.update('official_form_draft_artifacts', artifact.id, { document_id: storedDocument.id, encrypted_storage_status: 'stored_encrypted' }) || artifact;
    }
    store.addEvent('staff_official_irs_review_draft_generated', { case_id: linkedCase ? linkedCase.id : '', form_key: result.form.key, artifact_id: artifact ? artifact.id : '', document_id: storedDocument ? storedDocument.id : '', actor_role: actor.role || 'staff', sample_mode: sampleMode, written_field_count: result.writtenCount }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-${safeName}-staff-review-draft-not-filed.pdf"`);
    res.setHeader('X-JTS-Draft-Sha256', result.sha256);
    if (artifact) res.setHeader('X-JTS-Artifact-Id', artifact.id);
    if (storedDocument) res.setHeader('X-JTS-Document-Id', storedDocument.id);
    return res.send(result.buffer);
  } catch (error) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});


app.get('/api/staff/official-irs-forms/controlled-paid-pilot-gate', requireStaff, (req, res) => {
  return res.json({ ok: true, version: APP_VERSION, gate: buildOfficialIrsPaidPilotGate(process.env, store.storageSummary()) });
});

app.get('/api/cases/:id/official-irs-form-artifacts', requireUser, (req, res) => {
  const taxCase = officialIrsCase(req, res);
  if (!taxCase) return;
  const artifacts = store.list('official_form_draft_artifacts', (item) => item.case_id === taxCase.id && !item.deleted_at).map((item) => ({
    id: item.id,
    case_id: item.case_id,
    form_key: item.form_key,
    form_number: item.form_number,
    language: item.language,
    document_id: item.document_id || '',
    status: item.status,
    sample_mode: Boolean(item.sample_mode),
    professional_review_status: item.professional_review_status || 'not_reviewed',
    owner_release_status: item.owner_release_status || 'not_released',
    not_filed: item.not_filed !== false,
    filing_status: item.filing_status || 'not_submitted',
    created_at: item.created_at,
    updated_at: item.updated_at
  }));
  return res.json({ ok: true, version: APP_VERSION, artifacts });
});

app.get('/api/staff/official-irs-form-artifacts/:id/download', requireStaff, (req, res) => {
  const artifact = store.find('official_form_draft_artifacts', (item) => item.id === req.params.id && !item.deleted_at);
  if (!artifact || !artifact.document_id) return res.status(404).json({ ok: false, error: 'Stored review draft not found.' });
  const document = store.getDocument(artifact.document_id);
  const buffer = document && document.case_id === artifact.case_id ? store.readUploadedFile(document) : null;
  if (!document || !buffer) return res.status(404).json({ ok: false, error: 'Stored review draft not found.' });
  store.logAccess('official_irs_artifact_downloaded', { artifact_id: artifact.id, case_id: artifact.case_id, document_id: document.id, actor_user_id: req.user && req.user.id, actor_role: req.user && req.user.role }, req);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${String(document.original_name || 'official-irs-review-draft-not-filed.pdf').replace(/"/g, '')}"`);
  res.setHeader('X-JTS-Draft-Sha256', artifact.sha256 || document.sha256 || '');
  return res.send(buffer);
});

app.get('/api/staff/official-irs-form-artifacts', requireStaff, (req, res) => {
  const artifacts = store.list('official_form_draft_artifacts', (item) => !item.deleted_at).map((item) => ({
    id: item.id,
    case_id: item.case_id,
    form_key: item.form_key,
    form_number: item.form_number,
    language: item.language,
    document_id: item.document_id || '',
    status: item.status,
    sample_mode: Boolean(item.sample_mode),
    written_field_count: item.written_field_count,
    professional_review_status: item.professional_review_status || 'not_reviewed',
    owner_release_status: item.owner_release_status || 'not_released',
    not_filed: item.not_filed !== false,
    created_at: item.created_at,
    updated_at: item.updated_at
  }));
  return res.json({ ok: true, version: APP_VERSION, artifacts });
});

app.post('/api/professional/official-irs-form-artifacts/:id/signoff', requirePermission('review:signoff'), (req, res) => {
  const actor = req.user || {};
  if (String(actor.role || '').toLowerCase() !== 'professional') {
    return res.status(403).json({ ok: false, error: 'A verified professional account is required for professional form signoff.' });
  }
  const professional = store.find('professionals', (item) => !item.deleted_at && String(item.email || '').toLowerCase() === String(actor.email || '').toLowerCase());
  if (!professional) return res.status(403).json({ ok: false, error: 'No verified professional profile is linked to this account.' });
  const verification = buildCredentialVerificationPlan(professional);
  if (!verification.approved_for_final_release) {
    return res.status(403).json({ ok: false, error: 'Professional credentials or scope are not approved for final review.', verification });
  }
  const artifact = store.find('official_form_draft_artifacts', (item) => item.id === req.params.id && !item.deleted_at);
  if (!artifact) return res.status(404).json({ ok: false, error: 'Draft artifact not found.' });
  const body = req.body || {};
  const status = String(body.status || '').toLowerCase();
  if (!['professionally_approved', 'changes_requested'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'Status must be professionally_approved or changes_requested.' });
  }
  const signoff = store.insert('professional_signoffs', {
    case_id: artifact.case_id || '',
    artifact_id: artifact.id,
    form_key: artifact.form_key,
    form_number: artifact.form_number,
    professional_id: professional.id,
    user_id: actor.id,
    role_key: professional.role_key,
    credential_status: professional.credential_status,
    status,
    scope_confirmed: body.scope_confirmed === true,
    official_instructions_checked: body.official_instructions_checked === true,
    source_records_checked: body.source_records_checked === true,
    calculations_checked: body.calculations_checked === true,
    visual_review_completed: body.visual_review_completed === true,
    signature_fields_confirmed_blank: body.signature_fields_confirmed_blank === true,
    government_fields_confirmed_blank: body.government_fields_confirmed_blank === true,
    notes: safeDisplay(body.notes || '', 2000),
    signed_at: new Date().toISOString()
  });
  const requiredConfirmations = ['scope_confirmed','official_instructions_checked','source_records_checked','visual_review_completed','signature_fields_confirmed_blank','government_fields_confirmed_blank'];
  const missingConfirmations = requiredConfirmations.filter((key) => !signoff[key]);
  if (status === 'professionally_approved' && missingConfirmations.length) {
    store.remove('professional_signoffs', signoff.id);
    return res.status(400).json({ ok: false, error: 'All required professional-review confirmations must be completed before approval.', missing_confirmations: missingConfirmations });
  }
  const updated = store.update('official_form_draft_artifacts', artifact.id, {
    professional_review_status: status,
    professional_signoff_id: signoff.id,
    professional_id: professional.id,
    professional_reviewed_at: new Date().toISOString(),
    status: status === 'professionally_approved' ? 'professional_review_complete_owner_release_pending' : 'changes_requested'
  });
  store.addEvent('official_irs_form_professional_signoff_recorded', { artifact_id: artifact.id, form_key: artifact.form_key, professional_id: professional.id, status }, req);
  return res.json({ ok: true, version: APP_VERSION, artifact: updated, signoff: { id: signoff.id, status: signoff.status, signed_at: signoff.signed_at } });
});

app.post('/api/admin/official-irs-form-artifacts/:id/owner-release', adminGuard, (req, res) => {
  const artifact = store.find('official_form_draft_artifacts', (item) => item.id === req.params.id && !item.deleted_at);
  if (!artifact) return res.status(404).json({ ok: false, error: 'Draft artifact not found.' });
  if (artifact.professional_review_status !== 'professionally_approved') {
    return res.status(409).json({ ok: false, error: 'Professional approval is required before owner release.' });
  }
  const gate = buildOfficialIrsPaidPilotGate(process.env, store.storageSummary());
  if (!gate.readyForControlledPaidRealUserDrafts) {
    return res.status(503).json({ ok: false, error: 'Owner release remains blocked until the controlled paid-pilot gates pass.', blockers: gate.blockers });
  }
  const body = req.body || {};
  if (body.approve !== true) return res.status(400).json({ ok: false, error: 'Set approve=true to record owner release.' });
  const updated = store.update('official_form_draft_artifacts', artifact.id, {
    owner_release_status: 'released_for_customer_signature_review',
    owner_released_by: (req.user && req.user.id) || (req.staff && req.staff.id) || 'admin-token',
    owner_released_at: new Date().toISOString(),
    status: 'released_for_customer_signature_review_not_filed',
    not_filed: true,
    filing_status: 'not_submitted'
  });
  store.addEvent('official_irs_form_owner_release_recorded', { artifact_id: artifact.id, form_key: artifact.form_key, filing_status: 'not_submitted' }, req);
  return res.json({ ok: true, version: APP_VERSION, artifact: updated, warning: 'Owner release does not sign, file, transmit, or guarantee IRS acceptance.' });
});

app.get('/api/tax/ai-form-completion-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: AI_FIRST_FORM_COMPLETION_POLICY, pipeline: FORM_COMPLETION_PIPELINE });
});

app.get('/api/tax/form-automation-roadmap', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, roadmap: buildAutomationRoadmap() });
});

function form1040XOutputOptions(body = {}) {
  return {
    clientVerified: body.client_verified === true || body.client_verified === 'true',
    staffReleased: body.staff_released === true || body.staff_released === 'true' || body.professional_released === true || body.professional_released === 'true',
    productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true',
    signatureControlsApproved: process.env.FORM_1040X_SIGNATURE_CONTROLS_APPROVED === 'true'
  };
}

function register1040XRoutes(routeFormNumber) {
  app.get(`/api/tax/forms/${routeFormNumber}/official-output-readiness`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, readiness: build1040XOutputReadiness({ store }), source: IRS_1040X_OFFICIAL_SOURCE, policy: IRS_1040X_OUTPUT_POLICY });
  });

  app.get(`/api/tax/forms/${routeFormNumber}/field-map`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, field_map: build1040XFieldMapReport() });
  });

  app.get(`/api/tax/forms/${routeFormNumber}/organizer-schema`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, schema: build1040XOrganizerSchema() });
  });

  app.get(`/api/tax/forms/${routeFormNumber}/sample-cases`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, source: IRS_1040X_OFFICIAL_SOURCE, samples: build1040XSampleCases() });
  });

  app.post(`/api/tax/forms/${routeFormNumber}/completion-plan`, (req, res) => {
    const body = req.body || {};
    const plan = build1040XCompletionPlan(body.answers || body, form1040XOutputOptions(body));
    store.addEvent('form_1040x_completion_plan_generated', { missing_count: plan.validation.missing.length, error_count: plan.validation.errors.length, release_status: plan.output_gate.current_status }, req);
    res.status(plan.ok ? 200 : 400).json({ ok: plan.ok, version: APP_VERSION, plan });
  });

  app.post(`/api/tax/forms/${routeFormNumber}/sample-fill-audit`, (req, res) => {
    const body = req.body || {};
    const audit = build1040XSampleFillAudit(body.answers || body, form1040XOutputOptions(body));
    store.addEvent('form_1040x_sample_fill_audit_generated', { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
    res.json({ ok: true, version: APP_VERSION, audit });
  });

  app.post(`/api/tax/forms/${routeFormNumber}/verification-sheet`, (req, res) => {
    const body = req.body || {};
    const sheet = build1040XVerificationSheet(body.answers || body, form1040XOutputOptions(body));
    res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
  });

  app.post(`/api/tax/forms/${routeFormNumber}/draft-pdf`, async (req, res) => {
    try {
      const body = req.body || {};
      const buffer = await create1040XDraftPdfBuffer(body.answers || body, form1040XOutputOptions(body));
      store.addEvent('form_1040x_draft_pdf_generated', { mode: 'sample_or_internal_draft', byte_length: buffer.length }, req);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-1040x-amendment-organizer-qa-packet.pdf"');
      res.send(buffer);
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });
}

['1040-x', '1040x'].forEach(register1040XRoutes);



app.get('/api/tax/forms/:formNumber/interview', (req, res) => {
  const answers = parseAnswers(req.query.answers || req.query.sample_answers || {});
  res.json({ ok: true, version: APP_VERSION, questionnaire: buildQuestionnaire(req.params.formNumber, answers) });
});

app.post('/api/tax/forms/:formNumber/answer-check', (req, res) => {
  const body = req.body || {};
  const sourceRecord = body.source_record_id ? store.find('official_form_sources', (src) => src.id === body.source_record_id && !src.deleted_at) : null;
  const officialForm = body.official_form_id ? store.find('official_forms', (form) => form.id === body.official_form_id && !form.deleted_at) : null;
  const plan = buildFormCompletionPlan({ formNumber: req.params.formNumber, answers: body.answers || body, sourceRecord, officialForm });
  res.status(plan.ok ? 200 : 404).json({ ok: plan.ok, version: APP_VERSION, plan });
});

app.post('/api/tax/forms/:formNumber/sample-fill-audit', (req, res) => {
  const audit = buildSampleFillAudit(req.params.formNumber, (req.body || {}).answers || req.body || {});
  res.status(audit.ok ? 200 : 404).json({ ok: audit.ok, version: APP_VERSION, audit });
});

app.get('/api/staff/workflow-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, workflow_board: buildStaffWorkflowBoard({ store }) });
});

app.get('/api/staff/form-automation-review-queue', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, queue: buildExceptionReviewQueue({ store }), policy: AI_FIRST_FORM_COMPLETION_POLICY });
});

app.post('/api/staff/demo-data/seed', requireStaff, (req, res) => {
  const seeded = seedDemoData(store, { analyzeCase, buildFieldFillPlan, workpaperBinderForCase, buildReviewPlan, buildCaseActionPlan, chooseServiceFit, buildClientJourney });
  res.json({ ok: true, version: APP_VERSION, ...seeded });
});

app.get('/api/staff/production-config-events', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, events: store.list('production_config_events').slice(0, Number(req.query.limit) || 100) });
});

app.post('/api/staff/production-config-events', requireStaff, (req, res) => {
  const body = req.body || {};
  const event = store.insert('production_config_events', {
    id: `prod_${uuidv4()}`,
    status_key: safeDisplay(body.status_key || body.key || 'general_note', 80),
    status: safeDisplay(body.status || 'noted', 80),
    note: safeDisplay(body.note || '', 1000),
    actor_user_id: req.staff.id,
    actor_email: req.staff.email
  });
  store.addEvent('production_config_event_recorded', { production_config_event_id: event.id, status_key: event.status_key, status: event.status }, req);
  res.json({ ok: true, version: APP_VERSION, event });
});

app.get('/api/staff/pilot-cases', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, pilot_cases: buildPilotCaseBoard({ store }) });
});

app.post('/api/staff/security-plan/:statusKey', requireStaff, (req, res) => {
  const statusKey = safeDisplay(req.params.statusKey, 80);
  const status = ['not_started','in_progress','complete','blocked'].includes(String(req.body.status || '')) ? req.body.status : 'in_progress';
  const record = store.insert('security_plan_events', {
    status_key: statusKey,
    status,
    note: safeDisplay(req.body.note || '', 800),
    completed_at: status === 'complete' ? new Date().toISOString() : '',
    actor_user_id: req.user ? req.user.id : '',
    actor_email: req.user ? req.user.email : ''
  });
  store.addEvent('security_plan_status_updated', { status_key: statusKey, status }, req);
  res.json({ ok: true, record, security_plan: buildSecurityPlanReport({ store }) });
});

app.get('/api/config', (req, res) => {
  res.json({ ok: true, app: 'Justice Tax Solutions', version: APP_VERSION, base_url: requestBaseUrl(req), starting_paths: STARTING_PATHS, federal_mvp_forms: FEDERAL_MVP_FORMS, ny_mvp_forms: NY_MVP_FORMS, nyc_mvp_workflows: NYC_MVP_WORKFLOWS, pricing: pricingLedger(), ai_vendors_configured: configuredVendors(), review_roles: REVIEW_ROLES, review_tiers: REVIEW_TIERS, role_permissions: ROLE_PERMISSIONS, compliance_requirements: PREPARER_COMPLIANCE_REQUIREMENTS, official_form_uploads_ready: true, live_service_levels: LIVE_SERVICE_LEVELS, client_journey: LIVE_CLIENT_JOURNEY, operating_policies: OPERATING_POLICIES });
});

app.get('/api/me', (req, res) => {
  const user = currentUser(req);
  res.json({ ok: true, user: user ? publicUser(ensureReferralCode(user)) : null });
});


app.get('/api/platform/privacy-assurance', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, assurance: privacyAssurance.publicAssurance(req.query.language || 'English'), ai_document_consent: privacyAssurance.AI_DOCUMENT_CONSENT, live_document_processing_enabled: process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' && process.env.OWNER_APPROVED_LIVE_DOCUMENT_INTELLIGENCE === 'true' });
});

app.get('/api/account/mfa/status', requireMfaSessionUser, (req, res) => {
  res.json({ ok: true, mfa: mfa.publicMfaStatus(store, req.user), session: { auth_stage: (currentSession(req) || {}).auth_stage || '', mfa_verified: Boolean((currentSession(req) || {}).mfa) } });
});

app.post('/api/account/mfa/enroll', authLimiter, requireMfaSessionUser, async (req, res) => {
  const enrollment = mfa.startEnrollment(store, req.user);
  const qr_data_url = await QRCode.toDataURL(enrollment.otpauth_uri, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
  store.addEvent('mfa_enrollment_started', { user_id: req.user.id, role: req.user.role || '' }, req);
  res.json({ ok: true, secret: enrollment.secret, otpauth_uri: enrollment.otpauth_uri, qr_data_url, warning: 'Store the recovery codes securely after confirmation. The QR code and secret will not be shown again in production.' });
});

app.post('/api/account/mfa/confirm', authLimiter, requireMfaSessionUser, (req, res) => {
  try {
    const result = mfa.confirmEnrollment(store, req.user, (req.body || {}).code || '');
    issueSession(res, req.user, { authStage: 'complete', mfaVerified: true });
    store.addEvent('mfa_enrollment_confirmed', { user_id: req.user.id, role: req.user.role || '' }, req);
    res.json({ ok: true, mfa: mfa.publicMfaStatus(store, req.user), recovery_codes: result.recovery_codes, warning: 'Save these one-time recovery codes now. They will not be shown again.' });
  } catch (error) { res.status(400).json({ ok: false, error: error.message }); }
});

app.post('/api/account/mfa/verify', authLimiter, requireMfaSessionUser, (req, res) => {
  const result = mfa.verifyUserCode(store, req.user, (req.body || {}).code || '');
  if (!result.ok) return res.status(401).json({ ok: false, error: result.error, mfa_required: true });
  issueSession(res, req.user, { authStage: 'complete', mfaVerified: true });
  store.addEvent('mfa_login_completed', { user_id: req.user.id, method: result.method }, req);
  res.json({ ok: true, user: publicUser(req.user), mfa: mfa.publicMfaStatus(store, req.user) });
});

app.post('/api/account/mfa/recovery-codes/regenerate', requireUser, requireRecentMfa(), (req, res) => {
  try {
    const codes = mfa.regenerateRecoveryCodes(store, req.user, (req.body || {}).code || '');
    res.json({ ok: true, recovery_codes: codes, warning: 'Save these one-time codes now. Existing unused codes were revoked.' });
  } catch (error) { res.status(400).json({ ok: false, error: error.message }); }
});

app.get('/api/cases/:caseId/privacy-choice', requireUser, (req, res) => {
  const taxCase = store.find('cases', (row) => row.id === req.params.caseId && !row.deleted_at);
  if (!taxCase || (!isStaff(req.user) && taxCase.user_id !== req.user.id)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, choice: privacyAssurance.activePrivacyChoice(store, { userId: taxCase.user_id, caseId: taxCase.id }), policy: privacyAssurance.AI_DOCUMENT_CONSENT, assurance: privacyAssurance.publicAssurance(taxCase.language || 'English') });
});

app.post('/api/cases/:caseId/privacy-choice', requireUser, (req, res) => {
  const taxCase = store.find('cases', (row) => row.id === req.params.caseId && !row.deleted_at);
  if (!taxCase || (!isStaff(req.user) && taxCase.user_id !== req.user.id)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const body = req.body || {};
  const consented = body.ai_redacted_analysis_authorized === true || String(body.choice || '') === 'ai_redacted_analysis';
  const humanOnly = body.human_only === true || String(body.choice || '') === 'human_only';
  if (!consented && !humanOnly) return res.status(400).json({ ok: false, error: 'Choose AI-assisted redacted analysis or a human-only path.' });
  const choice = privacyAssurance.recordPrivacyChoice(store, { userId: taxCase.user_id || req.user.id, caseId: taxCase.id, consented, humanOnly, source: isStaff(req.user) ? 'staff_with_customer_instruction' : 'customer' });
  store.addEvent('document_privacy_choice_recorded', { case_id: taxCase.id, status: choice.status }, req);
  res.json({ ok: true, choice });
});

app.get('/api/platform/transactional-email-readiness', adminGuard, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, email: transactionalEmail.providerStatus(process.env), templates: Object.keys(transactionalEmail.TEMPLATES) });
});

app.get('/api/admin/production-foundation', adminGuard, async (req, res) => {
  try {
    const [databaseHealth, migrations, xfa] = await Promise.all([
      store.health(),
      store.migrationStatus(),
      xfaCompatibility.inventory(path.join(__dirname, 'assets', 'official-forms'))
    ]);
    const users = store.list('users', (row) => !row.deleted_at);
    const privileged = users.filter((row) => mfa.isPrivilegedRole(row.role));
    const enrolledPrivileged = privileged.filter((row) => mfa.publicMfaStatus(store, row).enrolled);
    const ai = aiDocumentReadiness(process.env);
    const policies = operationalPolicies.readiness(store);
    const commercial = { templates: commercialTerms.ensureTemplates(store), approval: commercialTerms.currentCommercialApproval(store), pricing_snapshot: commercialTerms.pricingSnapshot() };
    const externalGates = {
      stripe_key: Boolean(process.env.STRIPE_SECRET_KEY),
      stripe_webhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      live_sensitive_documents: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' && process.env.SECURITY_GO_LIVE_APPROVED === 'true',
      private_storage_configured: ['s3','r2'].includes(String(process.env.DOCUMENT_STORAGE_PROVIDER || '').toLowerCase()) || process.env.PERSISTENT_DISK_CONFIRMED === 'true',
      malware_scanner_configured: String(process.env.MALWARE_SCANNING_PROVIDER || 'disabled').toLowerCase() !== 'disabled',
      backup_restore_tested: process.env.BACKUP_RESTORE_TESTED === 'true',
      owner_paid_pilot_approved: process.env.OWNER_APPROVED_CONTROLLED_PAID_FORM_PILOT === 'true'
    };
    res.json({
      ok: true,
      version: APP_VERSION,
      storage: store.storageSummary(),
      database_health: databaseHealth,
      migrations,
      mfa: { privileged_accounts: privileged.length, enrolled_privileged: enrolledPrivileged.length, required_in_production: String(process.env.PRIVILEGED_MFA_REQUIRED || (process.env.NODE_ENV === 'production' ? 'true' : 'false')).toLowerCase() === 'true' },
      email: transactionalEmail.providerStatus(process.env),
      policies,
      commercial,
      ai: { provider_count: ai.policies.length, approved_ready_count: ai.eligible_document_vendors.length, configured_vendors: ai.configured_vendors, policies: ai.policies },
      xfa: { total_pdfs: xfa.total_pdfs, xfa_count: xfa.xfa_count, blocked_count: xfa.blocked_count, decision: xfa.sdk_evaluation.current_decision },
      tax_calculations: taxCalculationEngine.readiness ? taxCalculationEngine.readiness() : { version: taxCalculationEngine.VERSION || '0.1.84' },
      external_gates: externalGates,
      truth_boundary: 'Code readiness, configuration fields, and owner approval records do not prove that an external provider, production backup, restore, payment, email, scanner, OCR, AI, or professional workflow has passed a live end-to-end test.'
    });
  } catch (error) {
    res.status(503).json({ ok: false, error: 'Production foundation status could not be verified safely.', detail: process.env.NODE_ENV === 'production' ? undefined : error.message });
  }
});

app.get('/api/admin/guided-expansion-ledger', adminGuard, (req, res) => res.json({ ok: true, version: APP_VERSION, ledger: guidedExpansionLedger.summary() }));

app.get('/api/admin/operational-policies', adminGuard, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: operationalPolicies.readiness(store) });
});

app.post('/api/admin/operational-policies/:policyKey/approve', adminGuard, requireRecentMfa(), (req, res) => {
  try { res.json({ ok: true, policy: operationalPolicies.approvePolicy(store, { policyKey: req.params.policyKey, actor: req.user || req.staff || {}, notes: (req.body || {}).notes || '', reviewDate: (req.body || {}).next_review_at || '' }) }); }
  catch (error) { res.status(400).json({ ok: false, error: error.message }); }
});

app.post('/api/admin/security-incidents', adminGuard, requireRecentMfa(), (req, res) => {
  res.json({ ok: true, incident: operationalPolicies.createIncident(store, { actor: req.user || req.staff || {}, category: (req.body || {}).category, severity: (req.body || {}).severity, summary: (req.body || {}).summary }) });
});

app.post('/api/admin/incident-tabletop-exercises', adminGuard, requireRecentMfa(), (req, res) => {
  res.json({ ok: true, exercise: operationalPolicies.recordTabletopExercise(store, { actor: req.user || req.staff || {}, scenario: (req.body || {}).scenario, participants: (req.body || {}).participants, findings: (req.body || {}).findings, actions: (req.body || {}).actions }) });
});

app.get('/api/admin/commercial-terms', adminGuard, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, templates: commercialTerms.ensureTemplates(store), pricing: commercialTerms.pricingSnapshot(), approval: commercialTerms.currentCommercialApproval(store) });
});

app.post('/api/admin/commercial-terms/approve', adminGuard, requireRecentMfa(), (req, res) => {
  try { res.json({ ok: true, approval: commercialTerms.approveCommercialTerms(store, { actor: req.user || req.staff || {}, notes: (req.body || {}).notes || '' }) }); }
  catch (error) { res.status(400).json({ ok: false, error: error.message }); }
});

app.get('/api/cases/:caseId/engagement/:serviceKey', requireUser, (req, res) => {
  const taxCase = store.find('cases', (row) => row.id === req.params.caseId && !row.deleted_at);
  if (!taxCase || (!isStaff(req.user) && taxCase.user_id !== req.user.id)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const quote = store.list('quotes', (row) => row.case_id === taxCase.id && !row.deleted_at).sort((a,b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))[0] || null;
  res.json({ ok: true, engagement: commercialTerms.buildEngagement(store, { caseData: taxCase, user: req.user, serviceKey: req.params.serviceKey, quote }) });
});

app.post('/api/cases/:caseId/engagement/:serviceKey/accept', requireUser, (req, res) => {
  const taxCase = store.find('cases', (row) => row.id === req.params.caseId && !row.deleted_at);
  if (!taxCase || (!isStaff(req.user) && taxCase.user_id !== req.user.id)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  try {
    const quote = store.list('quotes', (row) => row.case_id === taxCase.id && !row.deleted_at).sort((a,b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0))[0] || null;
    const engagement = commercialTerms.buildEngagement(store, { caseData: taxCase, user: req.user, serviceKey: req.params.serviceKey, quote });
    const acceptance = commercialTerms.acceptEngagement(store, { engagement, user: req.user, acknowledgments: (req.body || {}).acknowledgments || {} });
    res.json({ ok: true, acceptance, checkout: commercialTerms.checkoutAllowed(store, { caseId: taxCase.id, serviceKey: req.params.serviceKey, userId: req.user.id }) });
  } catch (error) { res.status(400).json({ ok: false, error: error.message }); }
});

app.post('/api/signup', authLimiter, async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email || '');
  const password = String(body.password || '');
  if (!isReasonableEmail(email) || password.length < 8) return res.status(400).json({ ok: false, error: 'Enter an email and a password of at least 8 characters.' });
  const existing = store.find('users', (u) => !u.deleted_at && String(u.email || '').toLowerCase() === email);
  if (existing) return res.status(409).json({ ok: false, error: 'That email already has an account. Please sign in.' });
  const requestedRole = String(body.role || 'client').toLowerCase();
  const role = (body.staff_code && process.env.STAFF_SIGNUP_CODE && body.staff_code === process.env.STAFF_SIGNUP_CODE) ? (requestedRole === 'professional' ? 'professional' : 'staff') : 'client';
  const incomingReferralCode = normalizeReferralCode(body.referral_code || body.ref || body.referred_by_code || '');
  const referrer = incomingReferralCode ? findReferrerByCode(incomingReferralCode) : null;
  const user = store.insert('users', {
    id: `usr_${uuidv4()}`,
    name: safeDisplay(body.name || '', 160),
    email,
    password_hash: await bcrypt.hash(password, 10),
    language: body.language || 'English',
    role,
    staff_status: role === 'client' ? '' : (process.env.REQUIRE_STAFF_APPROVAL === 'true' ? 'pending' : 'active'),
    referral_code: generateUniqueReferralCode(email, role),
    helper_code: normalizeReferralCode(body.helper_code || ''),
    referred_by_code: referrer ? normalizeReferralCode(referrer.referral_code || referrer.code) : incomingReferralCode,
    referred_by_user_id: referrer && referrer.email ? referrer.id : '',
    email_verified: false
  });
  const verification = store.createTokenRecord('email_verification_tokens', { user_id: user.id, email: user.email, purpose: 'email_verification' }, 24 * 60);
  store.addEvent('signup_completed', { user_id: user.id, role: user.role, referred: Boolean(user.referred_by_code), verification_created: true }, req);
  const mfaStatus = mfa.publicMfaStatus(store, user);
  const authStage = mfaStatus.required ? 'password' : 'complete';
  issueSession(res, user, { authStage, mfaVerified: false, maxAgeSeconds: mfaStatus.required ? 10 * 60 : 30 * 24 * 60 * 60 });
  await deliverTransactionalEmailSafely({ to: user.email, templateKey: 'account_confirmation', language: user.language, displayName: user.name, userId: user.id, portalPath: `/verify-email.html?token=${encodeURIComponent(verification.rawToken)}` }, req);
  res.status(mfaStatus.required ? 202 : 200).json({ ok: true, user: publicUser(user), email_verification_required: true, mfa: mfaStatus, mfa_required: mfaStatus.required, enrollment_required: mfaStatus.required && !mfaStatus.enrolled, dev_verification_token: process.env.NODE_ENV === 'production' ? undefined : verification.rawToken });
});

app.post('/api/professional-interest', professionalInterestLimiter, (req, res) => {
  const body = req.body || {};
  const honeypot = safeDisplay(body.website || body.company_website || '', 200);
  const name = safeDisplay(body.name || '', 160);
  const email = normalizeEmail(body.email || '');
  const credential = safeDisplay(body.credential || '', 120);
  const serviceArea = safeDisplay(body.service_area || '', 160);
  const firmName = safeDisplay(body.firm_name || '', 200);
  const professionalWebsite = safeDisplay(body.professional_website || '', 500);
  const practiceFocus = safeDisplay(body.practice_focus || '', 1200);
  const clientTypes = safeDisplay(body.client_types || '', 800);
  const serviceMode = safeDisplay(body.service_mode || '', 120);
  const languages = safeDisplay(body.languages || '', 300);
  const availability = safeDisplay(body.availability || '', 500);
  const teamSize = safeDisplay(body.team_size || '', 60);
  const planPreference = safeDisplay(body.plan_preference || '', 60);
  const professionalGoals = (Array.isArray(body.professional_goals) ? body.professional_goals : [body.professional_goals])
    .map((value) => safeDisplay(value || '', 80))
    .filter((value) => ['claim-profile','qualified-inquiries','paid-review-services','team-tools','professional-workspace'].includes(value));
  const experience = safeDisplay(body.experience || '', 2000);
  const message = safeDisplay(body.message || '', 1500);
  const acknowledgment = String(body.accuracy_acknowledgment || '').toLowerCase();
  if (honeypot) return res.json({ ok: true, message: 'Thank you. Your professional inquiry has been received.' });
  if (name.length < 2 || !isReasonableEmail(email) || !credential) {
    return res.status(400).json({ ok: false, error: 'Please enter your name, professional email, and credential or professional role.' });
  }
  if (!['yes','true','on','1'].includes(acknowledgment)) {
    return res.status(400).json({ ok: false, error: 'Please confirm the accuracy and confidentiality acknowledgment.' });
  }
  const duplicateCutoff = Date.now() - (15 * 60 * 1000);
  const recentDuplicate = store.find('professional_interest_inquiries', (item) => !item.deleted_at && normalizeEmail(item.email || '') === email && new Date(item.created_at || 0).getTime() >= duplicateCutoff);
  if (recentDuplicate) {
    store.addEvent('professional_interest_duplicate_suppressed', { inquiry_id: recentDuplicate.id, email_hash: hashForAudit(email) }, req);
    return res.json({ ok: true, message: 'Thank you. Your professional inquiry has already been received and is awaiting review.' });
  }
  const inquiry = store.insert('professional_interest_inquiries', {
    id: `proinq_${uuidv4()}`,
    name,
    email,
    credential,
    service_area: serviceArea,
    firm_name: firmName,
    professional_website: /^https:\/\//i.test(professionalWebsite) ? professionalWebsite : '',
    practice_focus: practiceFocus,
    client_types: clientTypes,
    service_mode: serviceMode,
    languages,
    availability,
    team_size: teamSize,
    plan_preference: planPreference,
    professional_goals: [...new Set(professionalGoals)],
    experience,
    message,
    language: safeDisplay(body.language || 'English', 40),
    status: 'new',
    source_page: safeDisplay(body.source_page || '/tax-professionals.html', 200)
  });
  store.addEvent('professional_interest_submitted', { inquiry_id: inquiry.id, credential: inquiry.credential, service_area: inquiry.service_area, professional_goal_count: inquiry.professional_goals.length, plan_preference: inquiry.plan_preference }, req);
  return res.json({ ok: true, message: 'Thank you. Your professional inquiry has been received. Our team will review it and contact you if there may be a fit.' });
});

app.get('/api/staff/professional-interest', requireStaff, (req, res) => {
  const inquiries = store.list('professional_interest_inquiries').slice(0, Math.min(Number(req.query.limit) || 100, 250));
  res.json({ ok: true, version: APP_VERSION, inquiries });
});


app.get('/api/professional-directory', (req, res) => {
  try { res.json({ ok: true, ...professionalDirectory.listProfiles(store, req.query || {}) }); }
  catch (error) { res.status(503).json({ ok: false, error: 'The professional directory is temporarily unavailable.' }); }
});

app.get('/api/professional-directory/:slug', (req, res) => {
  try {
    const profile = professionalDirectory.getProfile(store, req.params.slug);
    if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
    return res.json({ ok: true, profile });
  } catch (error) { return res.status(503).json({ ok: false, error: 'The professional profile is temporarily unavailable.' }); }
});

app.post('/api/professional-directory/:slug/correction-request', professionalProfileFeedbackLimiter, (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  const body = req.body || {};
  const requestType = safeDisplay(body.request_type || '', 40).toLowerCase();
  const relationship = safeDisplay(body.relationship || '', 160);
  const explanation = safeDisplay(body.explanation || '', 2000);
  const sourceUrl = safeDisplay(body.source_url || '', 500);
  const contactEmail = normalizeEmail(body.contact_email || '');
  const acknowledgment = String(body.accuracy_acknowledgment || '').toLowerCase();
  if (!['correction','removal','duplicate','outdated-source','other'].includes(requestType)) return res.status(400).json({ ok: false, error: 'Choose the type of profile request.' });
  if (explanation.length < 20) return res.status(400).json({ ok: false, error: 'Please provide enough detail for us to review the request.' });
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ ok: false, error: 'Use an https link to a public source.' });
  if (contactEmail && !isReasonableEmail(contactEmail)) return res.status(400).json({ ok: false, error: 'Enter a valid email address or leave it blank.' });
  if (!['yes','true','on','1'].includes(acknowledgment)) return res.status(400).json({ ok: false, error: 'Confirm that the request is accurate and contains no confidential taxpayer information.' });
  const correction = store.insert('professional_profile_corrections', {
    id: `ppcorr_${uuidv4()}`,
    slug: profile.slug,
    profile_name: profile.name,
    profile_type: profile.profile_type,
    request_type: requestType,
    relationship,
    explanation,
    source_url: sourceUrl,
    contact_email: contactEmail,
    status: 'new',
    submitted_at: new Date().toISOString()
  });
  store.addEvent('professional_profile_correction_requested', { correction_id: correction.id, slug: correction.slug, request_type: correction.request_type }, req);
  return res.json({ ok: true, request: { id: correction.id, status: correction.status }, message: 'Thank you. We received the profile request and will review the public sources before making any change.' });
});

app.post('/api/professional-directory/:slug/claim-request', requireUser, (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  if (!profile.claimable || !profile.category_policy) return res.status(409).json({ ok: false, error: 'This profile category is not enabled for claims.' });
  const body = req.body || {};
  const relationship = safeDisplay(body.relationship || '', 120);
  const website = safeDisplay(body.website || '', 500);
  const explanation = safeDisplay(body.explanation || '', 1200);
  const acknowledgment = String(body.accuracy_acknowledgment || '').toLowerCase();
  if (!relationship || !['yes','true','on','1'].includes(acknowledgment)) return res.status(400).json({ ok: false, error: 'Please explain your relationship to the profile and confirm the accuracy statement.' });
  if (website && !/^https:\/\//i.test(website)) return res.status(400).json({ ok: false, error: 'Use an https link from the professional or firm website.' });
  const existing = professionalDirectory.claimForUser(store, req.user.id, profile.slug);
  if (existing && ['pending','approved','needs_more_information'].includes(existing.status)) return res.json({ ok: true, claim: existing, message: 'Your profile claim is already being reviewed.' });
  const claim = store.insert('professional_profile_claims', {
    id: `ppc_${uuidv4()}`,
    slug: profile.slug,
    profile_type: profile.profile_type,
    profile_name: profile.name,
    professional_category: profile.professional_category,
    professional_category_label: profile.professional_category_label,
    credential_policy: profile.category_policy.credential_review,
    representation_scope: profile.category_policy.representation_scope,
    claimable_category: true,
    user_id: req.user.id,
    user_email: req.user.email,
    relationship,
    website,
    explanation,
    status: 'pending',
    identity_check_complete: false,
    authority_check_complete: false,
    credential_check_complete: false,
    public_source_check_complete: false,
    owner_approved: false
  });
  store.addEvent('professional_profile_claim_requested', { claim_id: claim.id, slug: claim.slug, profile_type: claim.profile_type, professional_category: claim.professional_category }, req);
  return res.json({ ok: true, claim, message: 'Your claim request was received. The public profile will not change unless the required checks and final approval are completed.' });
});

app.get('/api/professional-profile/me', requireUser, (req, res) => {
  const claims = store.list('professional_profile_claims', (row) => !row.deleted_at && row.user_id === req.user.id);
  const drafts = store.list('professional_profile_drafts', (row) => !row.deleted_at && row.user_id === req.user.id);
  const profiles = claims.map((claim) => professionalDirectory.getProfile(store, claim.slug)).filter(Boolean);
  res.json({ ok: true, claims, drafts, profiles });
});

app.post('/api/professional-directory/:slug/draft', requireUser, (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  const claim = professionalDirectory.claimForUser(store, req.user.id, profile.slug);
  if (!claim || !['pending','needs_more_information','approved'].includes(claim.status)) return res.status(403).json({ ok: false, error: 'Submit a profile claim before suggesting public changes.' });
  try {
    const approvedChanges = professionalDirectory.sanitizeDraft(req.body || {});
    if (!Object.keys(approvedChanges).length) return res.status(400).json({ ok: false, error: 'Add at least one suggested profile change.' });
    const draft = store.insert('professional_profile_drafts', {
      id: `ppd_${uuidv4()}`,
      slug: profile.slug,
      claim_id: claim.id,
      user_id: req.user.id,
      approved_changes: approvedChanges,
      status: 'submitted'
    });
    store.addEvent('professional_profile_draft_submitted', { draft_id: draft.id, claim_id: claim.id, slug: profile.slug }, req);
    return res.json({ ok: true, draft, message: 'Your suggested changes were saved for review. They are not public yet.' });
  } catch (error) { return res.status(400).json({ ok: false, error: error.message }); }
});

app.get('/api/staff/professional-profile-claims', requireStaff, (req, res) => {
  const claims = store.list('professional_profile_claims').slice(0, Math.min(Number(req.query.limit) || 100, 250));
  const drafts = store.list('professional_profile_drafts').slice(0, Math.min(Number(req.query.limit) || 100, 250));
  res.json({ ok: true, version: APP_VERSION, claims, drafts });
});

app.get('/api/staff/professional-profile-operations', requireStaff, (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
  res.json({ ok: true, version: APP_VERSION, ...professionalProfileOperations.buildOperationsBoard(store, { limit }) });
});

app.post('/api/admin/professional-profile-corrections/:id/status', adminGuard, requireRecentMfa(), (req, res) => {
  const request = store.find('professional_profile_corrections', (row) => row.id === req.params.id && !row.deleted_at);
  if (!request) return res.status(404).json({ ok: false, error: 'Profile request not found.' });
  const body = req.body || {};
  const status = safeDisplay(body.status || '', 60);
  if (!['new','under_review','needs_more_information','resolved','declined'].includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported request status.' });
  const actionTaken = safeDisplay(body.action_taken || '', 500);
  if (status === 'resolved' && !actionTaken) return res.status(400).json({ ok: false, error: 'Record the action taken before resolving a profile request.' });
  const updated = store.update('professional_profile_corrections', request.id, {
    status,
    review_notes: safeDisplay(body.review_notes || '', 1600),
    action_taken: actionTaken,
    reviewed_at: new Date().toISOString(),
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  store.addEvent('professional_profile_correction_status_changed', { correction_id: request.id, slug: request.slug, status }, req);
  res.json({ ok: true, request: updated });
});

app.post('/api/admin/professional-directory/:slug/source-review', adminGuard, requireRecentMfa(), (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  const body = req.body || {};
  const status = safeDisplay(body.status || '', 60);
  const sourceUrl = safeDisplay(body.source_url || profile.source_url || '', 500);
  const nextReviewAt = safeDisplay(body.next_review_at || '', 40);
  if (!['current','update_needed','unavailable','removed'].includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported source-review status.' });
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ ok: false, error: 'Use an https public source link.' });
  if (status === 'current' && !sourceUrl) return res.status(400).json({ ok: false, error: 'A current official public source is required.' });
  if (status === 'current' && (!Number.isFinite(Date.parse(nextReviewAt)) || Date.parse(nextReviewAt) <= Date.now())) return res.status(400).json({ ok: false, error: 'Set a future source-review date before marking the source current.' });
  const review = store.insert('professional_profile_source_reviews', {
    id: `ppsrc_${uuidv4()}`,
    slug: profile.slug,
    status,
    source_url: sourceUrl,
    notes: safeDisplay(body.notes || '', 1600),
    reviewed_at: new Date().toISOString(),
    next_review_at: nextReviewAt,
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  store.addEvent('professional_profile_source_review_recorded', { review_id: review.id, slug: review.slug, status }, req);
  res.json({ ok: true, review });
});

app.post('/api/admin/professional-directory/:slug/credential-review', adminGuard, requireRecentMfa(), (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  const body = req.body || {};
  const status = safeDisplay(body.status || '', 60);
  const sourceUrl = safeDisplay(body.source_url || '', 500);
  const expiresAt = safeDisplay(body.expires_at || '', 40);
  const nextReviewAt = safeDisplay(body.next_review_at || '', 40);
  const dueAt = expiresAt || nextReviewAt;
  if (!['pending','confirmed','could_not_confirm','expired','not_applicable'].includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported credential-review status.' });
  if (status === 'confirmed' && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ ok: false, error: 'A current official credential source is required before confirmation.' });
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ ok: false, error: 'Use an https credential source link.' });
  if (['confirmed','not_applicable'].includes(status) && (!Number.isFinite(Date.parse(dueAt)) || Date.parse(dueAt) <= Date.now())) return res.status(400).json({ ok: false, error: 'Set a future credential expiration or review date.' });
  if (status === 'not_applicable' && safeDisplay(body.notes || '', 1600).length < 10) return res.status(400).json({ ok: false, error: 'Explain why credential verification is not applicable.' });
  const review = store.insert('professional_profile_credential_reviews', {
    id: `ppcred_${uuidv4()}`,
    slug: profile.slug,
    status,
    credential_type: safeDisplay(body.credential_type || '', 120),
    jurisdiction: safeDisplay(body.jurisdiction || '', 120),
    public_label: safeDisplay(body.public_label || 'Credential information reviewed', 120),
    source_url: sourceUrl,
    notes: safeDisplay(body.notes || '', 1600),
    reviewed_at: new Date().toISOString(),
    expires_at: expiresAt,
    next_review_at: nextReviewAt,
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  store.addEvent('professional_profile_credential_review_recorded', { review_id: review.id, slug: review.slug, status }, req);
  res.json({ ok: true, review, profile: professionalDirectory.getProfile(store, profile.slug) });
});

app.post('/api/admin/professional-profile-claims/:id/evidence', adminGuard, requireRecentMfa(), (req, res) => {
  const claim = store.find('professional_profile_claims', (row) => row.id === req.params.id && !row.deleted_at);
  if (!claim) return res.status(404).json({ ok: false, error: 'Profile claim not found.' });
  const body = req.body || {};
  const evidenceType = safeDisplay(body.evidence_type || '', 40);
  const status = safeDisplay(body.status || '', 60);
  const sourceUrl = safeDisplay(body.source_url || '', 500);
  const nextReviewAt = safeDisplay(body.next_review_at || '', 40);
  if (!professionalProfileOperations.CLAIM_EVIDENCE_TYPES.includes(evidenceType)) return res.status(400).json({ ok: false, error: 'Choose identity or authority evidence.' });
  if (!professionalProfileOperations.CLAIM_EVIDENCE_STATUSES.includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported evidence-review status.' });
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) return res.status(400).json({ ok: false, error: 'Use an https public source link.' });
  if (status === 'confirmed' && (!Number.isFinite(Date.parse(nextReviewAt)) || Date.parse(nextReviewAt) <= Date.now())) return res.status(400).json({ ok: false, error: 'Set a future evidence-review date before confirmation.' });
  const notes = safeDisplay(body.notes || '', 1600);
  if (status === 'confirmed' && notes.length < 10) return res.status(400).json({ ok: false, error: 'Record a concise, non-sensitive explanation of the evidence reviewed.' });
  const evidence = store.insert('professional_profile_claim_evidence', {
    id: `ppce_${uuidv4()}`,
    claim_id: claim.id,
    slug: claim.slug,
    evidence_type: evidenceType,
    status,
    source_url: sourceUrl,
    notes,
    reviewed_at: new Date().toISOString(),
    next_review_at: nextReviewAt,
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  const checks = professionalProfileOperations.claimReviewChecks(store, claim);
  store.update('professional_profile_claims', claim.id, {
    identity_check_complete: checks.identity_check_complete,
    authority_check_complete: checks.authority_check_complete,
    credential_check_complete: checks.credential_check_complete,
    public_source_check_complete: checks.public_source_check_complete
  });
  store.addEvent('professional_profile_claim_evidence_recorded', { evidence_id: evidence.id, claim_id: claim.id, slug: claim.slug, evidence_type: evidenceType, status }, req);
  res.json({ ok: true, evidence, checks });
});

app.post('/api/admin/professional-profile-drafts/:id/status', adminGuard, requireRecentMfa(), (req, res) => {
  const draft = store.find('professional_profile_drafts', (row) => row.id === req.params.id && !row.deleted_at);
  if (!draft) return res.status(404).json({ ok: false, error: 'Profile draft not found.' });
  const body = req.body || {};
  const status = safeDisplay(body.status || '', 60);
  if (!professionalProfileOperations.DRAFT_REVIEW_STATUSES.includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported draft-review status.' });
  const reviewNotes = safeDisplay(body.review_notes || '', 1600);
  if (['needs_more_information','declined'].includes(status) && reviewNotes.length < 10) return res.status(400).json({ ok: false, error: 'Add review notes for this draft decision.' });
  const updated = store.update('professional_profile_drafts', draft.id, {
    status,
    review_notes: reviewNotes,
    reviewed_at: new Date().toISOString(),
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  store.addEvent('professional_profile_draft_status_changed', { draft_id: draft.id, claim_id: draft.claim_id, slug: draft.slug, status }, req);
  res.json({ ok: true, draft: updated });
});

app.post('/api/admin/professional-profile-claims/:id/status', adminGuard, requireRecentMfa(), (req, res) => {
  const claim = store.find('professional_profile_claims', (row) => row.id === req.params.id && !row.deleted_at);
  if (!claim) return res.status(404).json({ ok: false, error: 'Profile claim not found.' });
  const body = req.body || {};
  const status = safeDisplay(body.status || '', 60);
  if (!['pending','needs_more_information','approved','declined'].includes(status)) return res.status(400).json({ ok: false, error: 'Choose a supported claim status.' });
  const checks = professionalProfileOperations.claimReviewChecks(store, claim);
  if (status === 'approved' && !checks.all_complete) return res.status(400).json({ ok: false, error: 'Confirmed identity and authority evidence, a current public-source review, and a current credential review or documented not-applicable decision are required before approval.', checks });
  const reviewNotes = safeDisplay(body.review_notes || '', 1200);
  if (['needs_more_information','declined'].includes(status) && reviewNotes.length < 10) return res.status(400).json({ ok: false, error: 'Add review notes for this claim decision.' });
  const updated = store.update('professional_profile_claims', claim.id, {
    identity_check_complete: checks.identity_check_complete,
    authority_check_complete: checks.authority_check_complete,
    credential_check_complete: checks.credential_check_complete,
    public_source_check_complete: checks.public_source_check_complete,
    status,
    review_notes: reviewNotes,
    reviewed_at: new Date().toISOString(),
    reviewed_by: (req.user || req.staff || {}).id || 'admin-token'
  });
  store.addEvent('professional_profile_claim_status_changed', { claim_id: claim.id, slug: claim.slug, status }, req);
  res.json({ ok: true, claim: updated, checks });
});

app.post('/api/admin/professional-directory/:slug/publish', adminGuard, requireRecentMfa(), (req, res) => {
  const profile = professionalDirectory.getProfile(store, req.params.slug);
  if (!profile) return res.status(404).json({ ok: false, error: 'Professional profile not found.' });
  const claim = store.list('professional_profile_claims', (row) => !row.deleted_at && row.slug === profile.slug && row.status === 'approved')
    .sort((a,b) => Date.parse(b.reviewed_at || b.updated_at || 0) - Date.parse(a.reviewed_at || a.updated_at || 0))[0] || null;
  const draft = claim ? store.list('professional_profile_drafts', (row) => !row.deleted_at && row.slug === profile.slug && row.claim_id === claim.id && row.status === 'approved_for_publication')
    .sort((a,b) => Date.parse(b.reviewed_at || b.updated_at || b.created_at || 0) - Date.parse(a.reviewed_at || a.updated_at || a.created_at || 0))[0] || null : null;
  const existingPublication = professionalDirectory.publicationFor(store, profile.slug);
  const readiness = professionalProfileOperations.publicationReadiness(store, profile, claim, draft, existingPublication);
  if (readiness.blockers.length) return res.status(400).json({ ok: false, error: 'The profile is not ready for owner publication.', readiness });
  if ((req.body || {}).owner_approval !== true) return res.status(400).json({ ok: false, error: 'Explicit owner approval is required before publication.' });
  const publication = store.insert('professional_profile_publications', {
    id: `ppub_${uuidv4()}`,
    slug: profile.slug,
    claim_id: claim.id,
    draft_id: draft.id,
    status: 'published',
    approved_changes: draft.approved_changes || {},
    review_snapshot: {
      identity_check_complete: readiness.checks.identity_check_complete,
      authority_check_complete: readiness.checks.authority_check_complete,
      credential_check_complete: readiness.checks.credential_check_complete,
      public_source_check_complete: readiness.checks.public_source_check_complete
    },
    published_at: new Date().toISOString(),
    published_by: (req.user || req.staff || {}).id || 'admin-token',
    owner_approved: true
  });
  store.update('professional_profile_drafts', draft.id, { status: 'published', publication_id: publication.id });
  store.update('professional_profile_claims', claim.id, { owner_approved: true, publication_id: publication.id });
  store.addEvent('professional_profile_published', { publication_id: publication.id, claim_id: claim.id, slug: profile.slug }, req);
  res.json({ ok: true, publication, profile: professionalDirectory.getProfile(store, profile.slug) });
});

app.post('/api/login', authLimiter, async (req, res) => {
  const email = normalizeEmail((req.body || {}).email || '');
  const user = store.find('users', (u) => !u.deleted_at && String(u.email || '').toLowerCase() === email);
  if (!user || !(await bcrypt.compare(String((req.body || {}).password || ''), user.password_hash || ''))) return res.status(401).json({ ok: false, error: 'Invalid email or password.' });
  const status = mfa.publicMfaStatus(store, user);
  if (status.required) {
    issueSession(res, user, { authStage: 'password', mfaVerified: false, maxAgeSeconds: 10 * 60 });
    store.addEvent('login_password_verified_mfa_pending', { user_id: user.id, enrollment_required: !status.enrolled }, req);
    return res.status(202).json({ ok: true, user: publicUser(ensureReferralCode(user)), mfa_required: true, enrollment_required: !status.enrolled, mfa: status });
  }
  issueSession(res, user, { authStage: 'complete', mfaVerified: false });
  store.addEvent('login_completed', { user_id: user.id }, req);
  res.json({ ok: true, user: publicUser(ensureReferralCode(user)), mfa: status });
});

app.post('/api/logout', (req, res) => {
  const session = currentSession(req);
  if (session && session.sid) store.insert('session_revocations', { session_id: session.sid, user_id: session.sub || '', reason: 'logout', revoked_at: new Date().toISOString() });
  res.clearCookie(SESSION_COOKIE, { ...sessionCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

app.post('/api/account/request-password-reset', authLimiter, async (req, res) => {
  const email = normalizeEmail((req.body || {}).email || '');
  const user = store.find('users', (u) => !u.deleted_at && String(u.email || '').toLowerCase() === email);
  if (user) {
    const token = store.createTokenRecord('password_reset_tokens', { user_id: user.id, email, purpose: 'password_reset' }, 90);
    store.addEvent('password_reset_requested', { user_id: user.id, email_hash: hashForAudit(email), delivery: transactionalEmail.providerStatus(process.env).provider }, req);
    await deliverTransactionalEmailSafely({ to: user.email, templateKey: 'password_reset', language: user.language, displayName: user.name, userId: user.id, portalPath: `/reset-password.html?token=${encodeURIComponent(token.rawToken)}` }, req);
    return res.json({ ok: true, message: 'If that email exists, a reset link will be sent.', dev_reset_token: process.env.NODE_ENV === 'production' ? undefined : token.rawToken });
  }
  res.json({ ok: true, message: 'If that email exists, a reset link will be sent.' });
});

app.post('/api/account/reset-password', authLimiter, async (req, res) => {
  const rawToken = String((req.body || {}).token || '');
  const password = String((req.body || {}).password || '');
  if (password.length < 8) return res.status(400).json({ ok: false, error: 'Use a password of at least 8 characters.' });
  const token = store.findValidToken('password_reset_tokens', rawToken);
  if (!token) return res.status(400).json({ ok: false, error: 'Invalid or expired reset token.' });
  const user = store.find('users', (u) => u.id === token.user_id && !u.deleted_at);
  if (!user) return res.status(404).json({ ok: false, error: 'Account not found.' });
  await bcrypt.hash(password, 10).then((password_hash) => store.update('users', user.id, { password_hash }));
  store.update('password_reset_tokens', token.id, { status: 'used', used_at: new Date().toISOString() });
  store.addEvent('password_reset_completed', { user_id: user.id }, req);
  res.json({ ok: true, message: 'Password updated. Please sign in.' });
});

app.post('/api/account/request-email-verification', authLimiter, requireUser, async (req, res) => {
  const token = store.createTokenRecord('email_verification_tokens', { user_id: req.user.id, email: req.user.email, purpose: 'email_verification' }, 24 * 60);
  store.addEvent('email_verification_requested', { user_id: req.user.id, delivery: transactionalEmail.providerStatus(process.env).provider }, req);
  await deliverTransactionalEmailSafely({ to: req.user.email, templateKey: 'account_confirmation', language: req.user.language, displayName: req.user.name, userId: req.user.id, portalPath: `/verify-email.html?token=${encodeURIComponent(token.rawToken)}` }, req);
  res.json({ ok: true, message: 'Verification link created.', dev_verification_token: process.env.NODE_ENV === 'production' ? undefined : token.rawToken });
});

app.post('/api/account/verify-email', authLimiter, (req, res) => {
  const token = store.findValidToken('email_verification_tokens', String((req.body || {}).token || ''));
  if (!token) return res.status(400).json({ ok: false, error: 'Invalid or expired verification token.' });
  const user = store.find('users', (u) => u.id === token.user_id && !u.deleted_at);
  if (!user) return res.status(404).json({ ok: false, error: 'Account not found.' });
  const updated = store.update('users', user.id, { email_verified: true, email_verified_at: new Date().toISOString() });
  store.update('email_verification_tokens', token.id, { status: 'used', used_at: new Date().toISOString() });
  store.addEvent('email_verified', { user_id: user.id }, req);
  res.json({ ok: true, user: publicUser(updated) });
});

app.get('/r/:code', (req, res) => {
  const code = normalizeReferralCode(req.params.code || req.query.ref || '');
  const source = safeDisplay(req.query.source || 'community_qr', 80) || 'community_qr';
  const campaign = safeDisplay(req.query.campaign || req.query.c || 'community-flyer', 120) || 'community-flyer';
  if (!code) return res.redirect(302, `/?source=${encodeURIComponent(source)}#start`);
  const referrer = findReferrerByCode(code);
  store.insert('qr_scans', { id: `scan_${uuidv4()}`, referrer_code: code, referrer_id: referrer ? referrer.id : '', referrer_email: referrer ? referrer.email : '', source, campaign, path: `/r/${code}`, ip_hash: hashForAudit(String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()), user_agent_hash: hashForAudit(req.headers['user-agent'] || ''), user_agent_summary: safeDisplay(req.headers['user-agent'] || '', 180) });
  store.addEvent('referral_qr_scan_logged', { code, source, campaign, known_referrer: Boolean(referrer) }, req);
  res.redirect(302, `/?ref=${encodeURIComponent(code)}&source=${encodeURIComponent(source)}#start`);
});

app.get('/api/platform/guided-tax-journey', (req, res) => {
  const spanish = guidedJourney.langIsSpanish(req.query.language || 'English');
  res.json({
    ok: true,
    version: APP_VERSION,
    journey_version: guidedJourney.VERSION,
    promise: spanish
      ? 'Responda una pregunta a la vez. Omitimos lo que no aplica y su inicio sigue siendo gratis.'
      : 'Answer one question at a time. We skip what does not apply, and your guided start remains free.',
    modes: Object.values(guidedJourney.JOURNEY_MODES).map((mode) => ({
      key: mode.key,
      label: spanish ? mode.label_es : mode.label,
      description: spanish ? mode.description_es : mode.description
    })),
    ai_choices: [
      { key: 'off', label: spanish ? 'Sin ayuda de IA' : 'No AI help', description: spanish ? 'Use solamente las preguntas y explicaciones integradas.' : 'Use only the built-in questions and explanations.' },
      { key: 'question_help_only', label: spanish ? 'Explicaciones opcionales con IA' : 'Optional AI explanations', description: spanish ? 'La IA puede explicar una pregunta solo cuando usted lo solicite. No recibe su caso completo.' : 'AI may explain a question only when you request it. It does not receive your full case.' }
    ],
    uncertainty_choices: Object.values(guidedJourney.UNCERTAINTY_REASONS).map((item) => ({
      key: item.key,
      label: spanish ? item.label_es : item.label
    })),
    uncertainty_policy: spanish
      ? 'No tiene que adivinar. Guardamos las respuestas inciertas para seguimiento y nunca las tratamos automáticamente como “No”.'
      : 'You do not have to guess. We save uncertain answers for follow-up and never automatically treat them as “No.”',
    customer_promises: spanish ? [
      'Una pregunta principal a la vez.',
      'Puede elegir “No estoy seguro todavía”, decirnos qué le ayudaría y continuar sin adivinar.',
      'Su trabajo no se borra si rechaza ayuda pagada.',
      'La IA es opcional y permanece desactivada hasta que usted la active.',
      'Puede cambiar a una consulta humana gratis.'
    ] : [
      'One main question at a time.',
      "You can choose “I'm not sure yet,” tell us what would help, and keep going without guessing.",
      'Your work is not erased if you decline paid help.',
      'AI is optional and stays off until you turn it on.',
      'You can switch to a free human consultation.'
    ],
    preparation_status: 'not_filed_or_submitted'
  });
});

app.post('/api/guided-journeys', guidedJourneyLimiter, (req, res) => {
  const body = req.body || {};
  const user = currentUser(req);
  const assistanceMode = ['guided','human_first','human_only'].includes(body.assistance_mode) ? body.assistance_mode : 'guided';
  const aiPreference = assistanceMode === 'human_only' ? 'none' : (body.ai_preference === 'question_help_only' ? 'question_help_only' : 'off');
  const created = guidedJourney.createJourneyRecord({
    language: body.language || 'English',
    assistanceMode,
    aiPreference,
    userId: user ? user.id : '',
    referralCode: normalizeReferralCode(body.referral_code || body.ref || ''),
    source: safeDisplay(body.source || 'public_guided_journey', 120)
  });
  created.record.access_token_hash = hashGuidedJourneyToken(created.accessToken);
  if (aiPreference !== 'off' && aiPreference !== 'none') {
    created.record.ai_question_help_consent = Boolean(body.ai_consent);
    if (!created.record.ai_question_help_consent) created.record.ai_preference = 'off';
  }
  const saved = store.insert('guided_journeys', created.record);
  saveGuidedJourneyEvent(saved, 'started', { status: saved.status }, req);
  res.status(201).json({ ok: true, version: APP_VERSION, access_token: created.accessToken, journey: guidedJourney.publicJourney(saved) });
});

app.get('/api/guided-journeys/:id', guidedJourneyLimiter, (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  return res.json({ ok: true, version: APP_VERSION, journey: guidedJourney.publicJourney(journey) });
});

app.post('/api/guided-journeys/:id/answers', guidedJourneyLimiter, (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  if (journey.assistance_mode !== 'guided') return res.status(409).json({ ok: false, error: 'This selection uses a human consultation instead of the guided questions.' });
  const questionId = safeDisplay((req.body || {}).question_id || '', 120);
  const result = guidedJourney.applyAnswer(journey, questionId, (req.body || {}).answer);
  if (!result.ok) return res.status(400).json({ ok: false, error: result.error });
  const updated = store.update('guided_journeys', journey.id, result.journey);
  saveGuidedJourneyEvent(updated, 'answered', {
    question_id: questionId,
    status: updated.status,
    uncertainty_reason: result.uncertainty_confirmation ? result.uncertainty_confirmation.reason : ''
  }, req);
  return res.json({
    ok: true,
    version: APP_VERSION,
    journey: guidedJourney.publicJourney(updated),
    uncertainty_confirmation: result.uncertainty_confirmation || null
  });
});

app.post('/api/guided-journeys/:id/back', guidedJourneyLimiter, (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  const result = guidedJourney.goBack(journey);
  const updated = store.update('guided_journeys', journey.id, result.journey);
  saveGuidedJourneyEvent(updated, 'moved_back', { status: updated.status }, req);
  return res.json({ ok: true, version: APP_VERSION, journey: guidedJourney.publicJourney(updated) });
});

app.post('/api/guided-journeys/:id/ai-preference', guidedJourneyLimiter, (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  const result = guidedJourney.setAiPreference(journey, safeDisplay((req.body || {}).preference || 'off', 60), Boolean((req.body || {}).consent));
  if (!result.ok) return res.status(409).json({ ok: false, error: result.error });
  const updated = store.update('guided_journeys', journey.id, result.journey);
  saveGuidedJourneyEvent(updated, 'ai_choice_changed', { status: updated.status }, req);
  return res.json({ ok: true, version: APP_VERSION, journey: guidedJourney.publicJourney(updated) });
});

app.post('/api/guided-journeys/:id/question-help', guidedJourneyLimiter, async (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  const publicState = guidedJourney.publicJourney(journey);
  const question = publicState.current_question;
  if (!question) return res.status(409).json({ ok: false, error: 'The guided questions are complete.' });
  const builtIn = guidedJourney.deterministicQuestionHelp(guidedJourney.QUESTIONS.find((item) => item.id === question.id), journey.language);
  if (journey.assistance_mode === 'human_only' || journey.ai_preference === 'none' || journey.ai_preference === 'off' || !journey.ai_question_help_consent) {
    store.insert('guided_question_help_events', { id: `gqh_${uuidv4()}`, journey_id: journey.id, question_id: question.id, help_type: 'built_in', ai_used: false });
    return res.json({ ok: true, version: APP_VERSION, help: builtIn });
  }
  const userQuestion = safeDisplay((req.body || {}).question || '', 1200);
  const aiResult = await runGuidedQuestionHelp({ question, user_question: userQuestion, language: journey.language }, { env: process.env });
  const help = aiResult.ai_used && aiResult.help
    ? { title: builtIn.title, explanation: safeDisplay(aiResult.help.explanation || builtIn.explanation, 1600), example: safeDisplay(aiResult.help.example || '', 1000), what_to_check: Array.isArray(aiResult.help.what_to_check) ? aiResult.help.what_to_check.map((item) => safeDisplay(item, 300)).slice(0, 8) : [], caution: safeDisplay(aiResult.help.caution || '', 600), needs_human_help: Boolean(aiResult.help.needs_human_help), ai_used: true }
    : { ...builtIn, note: guidedJourney.langIsSpanish(journey.language) ? 'La explicación integrada está disponible. La ayuda opcional con IA no está disponible en este momento.' : 'The built-in explanation is available. Optional AI help is not available right now.' };
  store.insert('guided_question_help_events', { id: `gqh_${uuidv4()}`, journey_id: journey.id, question_id: question.id, help_type: help.ai_used ? 'optional_ai' : 'built_in_fallback', ai_used: Boolean(help.ai_used), provider: help.ai_used ? safeDisplay(aiResult.vendor || '', 40) : '' });
  return res.json({ ok: true, version: APP_VERSION, help });
});

app.post('/api/guided-journeys/:id/complete', guidedJourneyLimiter, async (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  const state = guidedJourney.publicJourney(journey);
  if (state.current_question) return res.status(409).json({ ok: false, error: 'Please finish the remaining guided questions first.', journey: state });
  const body = req.body || {};
  const user = currentUser(req);
  const email = normalizeEmail(body.email || (user && user.email) || '');
  const name = safeDisplay(body.name || (user && user.name) || '', 160);
  const phone = safeDisplay(body.phone || '', 60);
  let savedCase = journey.case_id ? store.find('cases', (row) => row.id === journey.case_id && !row.deleted_at) : null;
  if (!savedCase && (email || user)) {
    const caseId = `case_${uuidv4()}`;
    const aiAllowed = journey.ai_preference === 'redacted_assistance' && Boolean(journey.ai_document_analysis_consent);
    const privacyChoice = privacyAssurance.recordPrivacyChoice(store, { userId: user ? user.id : '', caseId, consented: aiAllowed, humanOnly: !aiAllowed, source: 'guided_tax_journey' });
    const taxMap = guidedJourney.buildTaxMap(journey);
    const taxCase = {
      id: caseId,
      user_id: user ? user.id : '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      status: 'guided_start_complete',
      name,
      email,
      phone,
      language: journey.language,
      pathway: 'guided-tax-journey',
      selected_tier: 'free_self_service',
      guided_journey_id: journey.id,
      guided_answers: journey.answers,
      guided_tax_map: taxMap,
      guided_summary: guidedJourney.buildJourneySummary(journey),
      missing_items: guidedJourney.buildMissingChecklist(journey),
      flags: guidedJourney.buildContradictions(journey),
      professional_help_signals: guidedJourney.buildProfessionalSignals(journey),
      assistance_mode: journey.assistance_mode,
      ai_preference: journey.ai_preference,
      human_only_requested: !aiAllowed,
      ai_case_analysis_allowed: aiAllowed,
      ai_document_analysis_choice: privacyChoice.status,
      privacy_choice_id: privacyChoice.id,
      referral_code: journey.referral_code || '',
      free_work_preserved: true,
      payment_status: 'not_required_for_free_guided_start',
      preparation_status: 'not_filed_or_submitted',
      documents: [],
      document_count: 0
    };
    taxCase.ai_summary = await runAiSummary(taxCase);
    taxCase.customer_status_copy = {
      label: 'Guided start complete',
      headline: guidedJourney.langIsSpanish(journey.language) ? 'Su plan tributario inicial está listo.' : 'Your starting tax plan is ready.',
      next_step: guidedJourney.langIsSpanish(journey.language) ? 'Revise el resumen y continúe con el autoservicio disponible o solicite ayuda humana.' : 'Review the summary and continue with available self-service or request human help.'
    };
    savedCase = store.insert('cases', taxCase);
    store.update('guided_journeys', journey.id, { status: 'completed_and_saved', case_id: savedCase.id, contact_email: email, updated_at: new Date().toISOString() });
    if (email) await sendCaseTransactionalEmail(savedCase, 'intake_saved', `/dashboard.html?case=${encodeURIComponent(savedCase.id)}`, req, { source: 'guided_tax_journey' });
  } else {
    store.update('guided_journeys', journey.id, { status: 'completed', updated_at: new Date().toISOString() });
  }
  const finalJourney = store.find('guided_journeys', (row) => row.id === journey.id) || journey;
  saveGuidedJourneyEvent(finalJourney, 'completed', { status: finalJourney.status }, req);
  return res.json({ ok: true, version: APP_VERSION, journey: guidedJourney.publicJourney(finalJourney), case: savedCase ? publicCaseSummary(savedCase) : null, sign_in_required_to_view_saved_case: Boolean(savedCase && !user) });
});


app.get('/api/platform/guided-return-preparation', (req, res) => {
  const language = String(req.query.language || '').toLowerCase();
  const spanish = language === 'es' || language === 'español' || language === 'spanish';
  const gate = guidedReturnRealUserGate();
  return res.json({
    ok: true,
    version: APP_VERSION,
    guided_return_version: guidedReturnPreparation.VERSION,
    tax_year: guidedReturnPreparation.TAX_YEAR,
    first_lane: {
      current_year_form_1040: true,
      w2_income: true,
      taxable_and_tax_exempt_interest: true,
      common_filing_statuses: true,
      standard_deduction: true,
      common_dependents_and_child_credits: true,
      common_childcare_credit: true,
      common_aotc_education_credit: true,
      common_lifetime_learning_credit: true,
      common_earned_income_credit_calculation: true,
      controlled_schedule_eic_sample: true,
      controlled_schedule_8812_sample: true,
      one_two_and_three_or_more_child_actc_methods: true,
      dependent_standard_deduction: true,
      source_document_verification: true,
      customer_verification: true,
      downloadable_customer_review_draft: true,
      optional_paid_review_request: true,
      released_state_module: false
    },
    limitations: spanish ? [
      'Este primer camino usa reglas federales de 2025 y no presenta una declaración.',
      'El cálculo común del Crédito por Ingreso del Trabajo, una muestra controlada del Anexo EIC y un camino común controlado del Anexo 8812 están incluidos cuando se verifican los datos requeridos; los identificadores reales, la verificación profesional, las declaraciones estatales y las situaciones complejas todavía requieren pasos separados.',
      'La entrada de datos reales permanece cerrada hasta que terminen los controles de seguridad y aprobación.'
    ] : [
      'This first lane uses 2025 federal rules and does not file a return.',
      'Common Earned Income Credit, a controlled Schedule EIC sample, and a controlled Schedule 8812 common lane are included when required facts are verified; real identifiers, professional verification, state returns, Credit Limit Worksheet B situations, combat pay, Puerto Rico residency, and other complex situations still require separate steps.',
      'Real taxpayer-data entry remains closed until security and approval controls are complete.'
    ],
    real_user_data_entry_ready: gate.ready,
    sample_mode_required: !gate.ready,
    preparation_status: 'not_signed_not_filed_not_submitted'
  });
});

app.post('/api/guided-journeys/:id/return-preparation', guidedJourneyLimiter, (req, res) => {
  const journey = findAuthorizedGuidedJourney(req, req.params.id);
  if (!journey) return res.status(404).json({ ok: false, error: 'Guided tax session not found.' });
  if (journey.assistance_mode === 'human_only') return res.status(409).json({ ok: false, error: 'This matter is set to human-only help. Request or continue the human consultation instead.' });
  const journeyState = guidedJourney.publicJourney(journey);
  if (journeyState.current_question) return res.status(409).json({ ok: false, error: 'Please finish the starting questions before continuing to return preparation.', journey: journeyState });
  const existingRow = store.find('guided_return_preparations', (row) => row.journey_id === journey.id && !row.deleted_at);
  if (existingRow) {
    let existing = openGuidedReturnPreparation(existingRow);
    const user = currentUser(req);
    const replacementToken = crypto.randomBytes(32).toString('hex');
    existing = {
      ...existing,
      user_id: user && !existing.user_id ? user.id : existing.user_id,
      access_token_hash: hashGuidedReturnPreparationToken(replacementToken),
      updated_at: new Date().toISOString()
    };
    saveGuidedReturnPreparation(existing);
    return res.json({
      ok: true,
      version: APP_VERSION,
      preparation: guidedReturnPreparation.publicRecord(existing),
      access_token: replacementToken,
      resumed_existing: true,
      real_user_data_entry_ready: guidedReturnRealUserGate().ready
    });
  }
  const requestedSample = (req.body || {}).sample_mode !== false && (req.body || {}).sample_mode !== 'false';
  const user = currentUser(req);
  const gate = guidedReturnRealUserGate();
  const sampleMode = requestedSample || !gate.ready;
  if (!sampleMode && !user) return res.status(401).json({ ok: false, error: 'Sign in before entering real taxpayer information.' });
  if (!sampleMode && !gate.ready) return res.status(503).json({ ok: false, error: 'Real taxpayer information cannot be entered yet. The secure production controls are not complete.', blockers: gate.blockers });
  const created = guidedReturnPreparation.createRecord({
    journey,
    userId: user ? user.id : '',
    caseId: journey.case_id || '',
    sampleMode
  });
  created.record.access_token_hash = hashGuidedReturnPreparationToken(created.accessToken);
  const saved = saveGuidedReturnPreparation(created.record);
  saveGuidedReturnPreparationEvent(created.record, 'started', { status: created.record.status }, req);
  return res.status(201).json({
    ok: true,
    version: APP_VERSION,
    access_token: created.accessToken,
    preparation: guidedReturnPreparation.publicRecord(openGuidedReturnPreparation(saved)),
    real_user_data_entry_ready: gate.ready,
    sample_mode_required: !gate.ready
  });
});

app.get('/api/guided-return-preparations/:id', guidedJourneyLimiter, (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  return res.json({ ok: true, version: APP_VERSION, preparation: guidedReturnPreparation.publicRecord(preparation), real_user_data_entry_ready: guidedReturnRealUserGate().ready });
});

app.post('/api/guided-return-preparations/:id/answers', guidedJourneyLimiter, (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  const questionId = safeDisplay((req.body || {}).question_id || '', 140);
  const result = guidedReturnPreparation.applyAnswer(preparation, questionId, (req.body || {}).answer);
  if (!result.ok) return res.status(400).json({ ok: false, error: result.error });
  saveGuidedReturnPreparation(result.record);
  saveGuidedReturnPreparationEvent(result.record, 'answered', {
    question_id: questionId,
    status: result.record.status,
    uncertainty_reason: result.uncertainty_confirmation ? result.uncertainty_confirmation.reason : ''
  }, req);
  return res.json({ ok: true, version: APP_VERSION, preparation: guidedReturnPreparation.publicRecord(result.record), uncertainty_confirmation: result.uncertainty_confirmation || null });
});

app.post('/api/guided-return-preparations/:id/back', guidedJourneyLimiter, (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  const result = guidedReturnPreparation.goBack(preparation);
  saveGuidedReturnPreparation(result.record);
  saveGuidedReturnPreparationEvent(result.record, 'moved_back', { status: result.record.status }, req);
  return res.json({ ok: true, version: APP_VERSION, preparation: guidedReturnPreparation.publicRecord(result.record) });
});

app.get('/api/guided-return-preparations/:id/review-draft.pdf', guidedJourneyLimiter, async (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  if (guidedReturnPreparation.nextQuestion(preparation)) return res.status(409).json({ ok: false, error: 'Finish the guided return questions before downloading the review draft.' });
  try {
    const pdf = await guidedReturnPreparation.createReviewDraftPdf(preparation);
    saveGuidedReturnPreparationEvent(preparation, 'review_draft_downloaded', { status: preparation.status }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-2025-federal-return-review-draft.pdf"');
    res.setHeader('Cache-Control', 'no-store, private');
    return res.send(pdf);
  } catch (error) {
    return res.status(500).json({ ok: false, error: 'The review draft could not be created safely.' });
  }
});

app.get('/api/guided-return-preparations/:id/official-simple-1040-sample.pdf', guidedJourneyLimiter, async (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  if (!preparation.sample_mode) return res.status(409).json({ ok: false, error: 'This endpoint creates only a controlled sample official form.' });
  try {
    const pdf = await guidedReturnPreparation.createOfficialSimple1040Sample(preparation);
    saveGuidedReturnPreparationEvent(preparation, 'official_simple_1040_sample_downloaded', { status: preparation.status }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-2025-form-1040-draft-not-filed.pdf"');
    res.setHeader('Cache-Control', 'no-store, private');
    return res.send(pdf);
  } catch (error) {
    return res.status(409).json({ ok: false, error: safeDisplay(error.message || 'The official sample could not be created.', 300) });
  }
});

app.get('/api/guided-return-preparations/:id/official-schedule-eic-sample.pdf', guidedJourneyLimiter, async (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  if (!preparation.sample_mode) return res.status(409).json({ ok: false, error: 'This endpoint creates only a controlled sample official form.' });
  try {
    const pdf = await guidedReturnPreparation.createOfficialScheduleEicSample(preparation);
    saveGuidedReturnPreparationEvent(preparation, 'official_schedule_eic_sample_downloaded', { status: preparation.status, real_identifiers_included: false, professional_verification_complete: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-2025-schedule-eic-draft-not-filed.pdf"');
    res.setHeader('Cache-Control', 'no-store, private');
    return res.send(pdf);
  } catch (error) {
    return res.status(409).json({ ok: false, error: safeDisplay(error.message || 'The Schedule EIC sample could not be created.', 300) });
  }
});

app.get('/api/guided-return-preparations/:id/official-schedule-8812-sample.pdf', guidedJourneyLimiter, async (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  if (!preparation.sample_mode) return res.status(409).json({ ok: false, error: 'This endpoint creates only a controlled sample official form.' });
  try {
    const pdf = await guidedReturnPreparation.createOfficialSchedule8812Sample(preparation);
    saveGuidedReturnPreparationEvent(preparation, 'official_schedule_8812_sample_downloaded', { status: preparation.status, real_identifiers_included: false, professional_verification_complete: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-2025-schedule-8812-draft-not-filed.pdf"');
    res.setHeader('Cache-Control', 'no-store, private');
    return res.send(pdf);
  } catch (error) {
    return res.status(409).json({ ok: false, error: safeDisplay(error.message || 'The Schedule 8812 sample could not be created.', 300) });
  }
});

app.post('/api/guided-return-preparations/:id/request-review', guidedJourneyLimiter, async (req, res) => {
  const preparation = findAuthorizedGuidedReturnPreparation(req, req.params.id);
  if (!preparation) return res.status(404).json({ ok: false, error: 'Guided return session not found.' });
  const existing = preparation.review_request_id ? store.find('professional_session_requests', (row) => row.id === preparation.review_request_id && !row.deleted_at) : null;
  if (existing) return res.json({ ok: true, version: APP_VERSION, request: { id: existing.id, status: existing.status, payment_status: existing.payment_status }, duplicate_prevented: true });
  const user = currentUser(req);
  const taxCase = preparation.case_id ? store.find('cases', (row) => row.id === preparation.case_id && !row.deleted_at) : null;
  const body = req.body || {};
  const requestRecord = guidedReturnPreparation.buildReviewRequest(preparation, {
    caseId: preparation.case_id || '',
    userId: user ? user.id : preparation.user_id || '',
    email: normalizeEmail(body.email || (taxCase && taxCase.email) || (user && user.email) || ''),
    name: safeDisplay(body.name || (taxCase && taxCase.name) || (user && user.name) || '', 160)
  });
  const savedRequest = store.insert('professional_session_requests', requestRecord);
  store.insert('review_requests', {
    id: `review_${uuidv4()}`,
    case_id: requestRecord.case_id,
    user_id: requestRecord.user_id,
    preparation_id: preparation.id,
    professional_session_request_id: savedRequest.id,
    requested_level: requestRecord.requested_level,
    status: 'scope_and_quote_needed',
    payment_status: 'not_requested',
    free_work_preserved: true,
    not_filed: true
  });
  const updated = { ...preparation, review_requested_at: new Date().toISOString(), review_request_id: savedRequest.id, status: 'optional_review_requested', updated_at: new Date().toISOString() };
  saveGuidedReturnPreparation(updated);
  saveGuidedReturnPreparationEvent(updated, 'optional_review_requested', { status: updated.status }, req);
  if (requestRecord.email) {
    await deliverTransactionalEmailSafely({
      to: requestRecord.email,
      templateKey: 'consultation_request',
      language: preparation.language,
      displayName: requestRecord.name,
      caseId: requestRecord.case_id,
      userId: requestRecord.user_id,
      portalPath: '/guided-return-preparation.html',
      metadata: { optional_return_confidence_check: true, no_payment_created: true }
    }, req);
  }
  return res.status(201).json({
    ok: true,
    version: APP_VERSION,
    request: { id: savedRequest.id, status: savedRequest.status, payment_status: savedRequest.payment_status },
    payment_created: false,
    message: guidedReturnPreparation.spanish(preparation.language)
      ? 'Guardamos su solicitud de revisión opcional. No se creó ningún cobro. Verá el alcance y el precio antes de decidir.'
      : 'Your optional review request was saved. No charge was created. You will see the scope and price before deciding.'
  });
});

app.post('/api/human-consultations', humanConsultationLimiter, async (req, res) => {
  const body = req.body || {};
  const validation = guidedJourney.validateConsultationPayload(body);
  if (!validation.ok) return res.status(400).json({ ok: false, error: validation.errors.join(' '), errors: validation.errors });
  const user = currentUser(req);
  let linkedJourney = null;
  if (body.journey_id) linkedJourney = findAuthorizedGuidedJourney(req, safeDisplay(body.journey_id, 120));
  const records = guidedJourney.buildHumanConsultationCase(body, { user, referralCode: normalizeReferralCode(body.referral_code || (linkedJourney && linkedJourney.referral_code) || '') });
  const privacyChoice = privacyAssurance.recordPrivacyChoice(store, { userId: user ? user.id : '', caseId: records.caseRecord.id, consented: false, humanOnly: true, source: records.requestRecord.assistance_mode === 'human_only' ? 'public_no_ai_consultation' : 'public_human_first_consultation' });
  records.caseRecord.privacy_choice_id = privacyChoice.id;
  records.caseRecord.ai_document_analysis_choice = privacyChoice.status;
  records.caseRecord.guided_journey_id = linkedJourney ? linkedJourney.id : '';
  const savedCase = store.insert('cases', records.caseRecord);
  const requestRecord = store.insert('human_consultation_requests', records.requestRecord);
  const sessionRecord = store.insert('professional_session_requests', records.sessionRecord);
  const appointmentRecord = store.insert('appointment_scheduling_events', records.appointmentRecord);
  if (linkedJourney) store.update('guided_journeys', linkedJourney.id, { status: 'human_consultation_requested', case_id: savedCase.id, consultation_request_id: requestRecord.id, assistance_mode: records.caseRecord.assistance_mode, ai_preference: records.caseRecord.ai_preference, updated_at: new Date().toISOString() });
  store.addEvent('free_human_consultation_requested', { case_id: savedCase.id, request_id: requestRecord.id, assistance_mode: savedCase.assistance_mode, meeting_mode: requestRecord.meeting_mode, professional_requested: requestRecord.preferred_person === 'tax_professional' }, req);
  await deliverTransactionalEmailSafely({ to: savedCase.email, templateKey: 'consultation_request', language: savedCase.language, displayName: savedCase.name, caseId: savedCase.id, userId: savedCase.user_id || '', portalPath: '/human-only-tax-help.html?submitted=1', metadata: { free_introductory_consultation: true, assistance_mode: savedCase.assistance_mode } }, req);
  return res.status(201).json({
    ok: true,
    version: APP_VERSION,
    request_id: requestRecord.id,
    case_id: savedCase.id,
    free_introductory_consultation: true,
    payment_required_now: false,
    ai_assistance_active: false,
    assistance_mode: savedCase.assistance_mode,
    message: guidedJourney.langIsSpanish(savedCase.language)
      ? 'Su solicitud de consulta gratis fue guardada. Una persona se comunicará con usted sobre un horario disponible. No se agregó ningún cargo.'
      : 'Your free consultation request was saved. A person will follow up about an available time. No charge was added.'
  });
});


app.post('/api/intake', upload.array('documents', 10), async (req, res) => {
  try {
    const body = req.body || {};
    const user = currentUser(req);
    const lockedReferralCode = normalizeReferralCode((user && user.referred_by_code) || body.referral_code || body.ref || '');
    const analysis = analyzeCase(body);
    const unifiedStartResult = buildUnifiedIntakeResult(body, analysis);
    const intakeQualityGate = buildIntakeQualityGate(body, req.files || []);
    if (!intakeQualityGate.ok) {
      return res.status(400).json({ ok: false, error: `Required intake item missing: ${intakeQualityGate.issues.map((i) => i.label).join(', ')}`, intake_quality_gate: intakeQualityGate });
    }
    const preliminaryConsent = consentFromBody(body, Boolean((req.files || []).length));
    const consentCheck = consentValidation(preliminaryConsent, { hasDocuments: Boolean((req.files || []).length), pathway: body.pathway || 'not-sure', riskLevel: analysis.risk_level });
    if (!consentCheck.ok) {
      return res.status(400).json({ ok: false, error: `Required acknowledgment missing: ${consentCheck.missing.join(', ')}`, missing_consents: consentCheck.missing, consent_model: CLIENT_CONSENT_MODEL });
    }
    const uploadGate = validateSensitiveUploadRequest(req.files || [], body);
    if (!uploadGate.ok) {
      store.addEvent('sensitive_upload_blocked_by_production_gate', { reason: uploadGate.error, file_count: (req.files || []).length, pathway: body.pathway || '' }, req);
      return res.status(403).json({ ok: false, error: uploadGate.error, upload_policy: uploadGate.policy });
    }
    const files = req.files || [];
    const validationFailures = files
      .map((file) => validateDocumentFile(file))
      .filter((result) => !result.ok);
    if (validationFailures.length) {
      return res.status(400).json({
        ok: false,
        error: 'One or more documents failed file-safety validation.',
        document_validation_errors: validationFailures.map((result) => ({ original_name: result.original_name, errors: result.errors, warnings: result.warnings }))
      });
    }
    const caseId = `case_${uuidv4()}`;
    const assistanceMode = ['guided','human_first','human_only'].includes(String(body.assistance_mode || '').toLowerCase()) ? String(body.assistance_mode).toLowerCase() : 'guided';
    const aiChoice = String(body.ai_document_analysis_choice || body.ai_document_consent || '').toLowerCase();
    const aiConsentRequested = ['ai_redacted_analysis','yes','true','on','1'].includes(aiChoice);
    const aiConsent = assistanceMode === 'human_only' ? false : aiConsentRequested;
    const humanOnly = assistanceMode === 'human_only' || !aiConsent || ['human_only','no','false','off','0'].includes(aiChoice);
    const privacyChoice = privacyAssurance.recordPrivacyChoice(store, { userId: user ? user.id : '', caseId, consented: aiConsent, humanOnly, source: user ? 'customer_intake' : 'guest_intake' });
    const preliminaryTaxCase = {
      id: caseId,
      user_id: user ? user.id : '',
      privacy_choice_id: privacyChoice.id,
      assistance_mode: assistanceMode,
      human_only_requested: assistanceMode === 'human_only',
      ai_case_analysis_allowed: assistanceMode !== 'human_only' && aiConsent,
      name: safeDisplay(body.name || (user && user.name) || '', 160),
      email: safeDisplay(body.email || (user && user.email) || '', 180).toLowerCase(),
      phone: safeDisplay(body.phone || '', 60),
      language: safeDisplay(body.language || 'English', 60),
      pathway: safeDisplay(body.pathway || 'not-sure', 80),
      tax_years: safeDisplay(body.taxYears || '', 200),
      agency: analysis.agency || '',
      risk_level: analysis.risk_level || '',
      flags: analysis.flags || []
    };
    const freeEligibility = evaluateFreeEligibility({
      taxYear: String(body.taxYears || '').match(/20\d{2}/)?.[0] || 2025,
      state: /new york|\bny\b|nyc/i.test(String(body.stateCityIssues || body.state || '')) ? 'NY' : safeDisplay(body.state || '', 20),
      residenceStatus: body.residenceStatus || body.nyResidency || body.residency || '',
      city: body.cityResidence || body.city || body.stateCityIssues || '',
      incomeTypes: body.incomeTypes || '',
      selfEmployed: /1099|gig|self.employ|schedule c/i.test(String(body.incomeTypes || body.description || '')),
      amended: String(body.pathway || '') === 'past-return-review',
      priorYear: /prior|unfiled|202[0-4]/i.test(String(body.taxYears || body.description || '')),
      requestedHumanHelp: ['simple_return_ptin_review','gig_worker_cpa_review','tax_debt_ea_review','tax_attorney_review'].includes(commercialTerms.normalizeServiceKey(body.selectedTier || body.selected_tier || '')),
      issueType: body.pathway || '',
      description: body.description || '',
      riskFlags: (analysis.flags || []).map((flag) => flag.key || flag.label || '').join(' ')
    }, process.env);
    const docs = [];
    for (const file of files) {
      const processed = await ingestUploadedDocument({
        caseId,
        file,
        taxCase: preliminaryTaxCase,
        uploadMode: uploadGate.upload_mode,
        env: process.env
      });
      docs.push(safeDocumentSummary(processed.document));
    }
    const taxCase = {
      id: caseId,
      user_id: user ? user.id : '',
      privacy_choice_id: privacyChoice.id,
      ai_document_analysis_choice: privacyChoice.status,
      assistance_mode: assistanceMode,
      human_only_requested: assistanceMode === 'human_only',
      ai_case_analysis_allowed: assistanceMode !== 'human_only' && aiConsent,
      created_at: new Date().toISOString(),
      status: 'started',
      name: safeDisplay(body.name || (user && user.name) || '', 160),
      email: safeDisplay(body.email || (user && user.email) || '', 180).toLowerCase(),
      phone: safeDisplay(body.phone || '', 60),
      language: safeDisplay(body.language || 'English', 60),
      pathway: safeDisplay(body.pathway || 'not-sure', 80),
      selected_tier: safeDisplay(body.selectedTier || body.selected_tier || 'free_starting_point', 80),
      unified_start_result: unifiedStartResult,
      intake_summary_type: unifiedStartResult.primary_summary ? unifiedStartResult.primary_summary.title : '',
      free_truth_check_confirmed: Boolean(unifiedStartResult.free_summary_confirmed),
      initial_amendment_screening_free: Boolean(unifiedStartResult.initial_amendment_screening_free),
      free_service_version: FREE_SERVICE_VERSION,
      free_eligibility: freeEligibility,
      free_service_status: freeEligibility.status,
      free_work_preserved: true,
      state_local_free_treatment: freeEligibility.state_local_treatment,
      staff_tax_intake_record: unifiedStartResult.staff_queue_record,
      primary_concern: safeDisplay(body.primaryConcern || '', 240),
      description: safeDisplay(body.description || '', 3500),
      notice_text: safeDisplay(body.noticeText || '', 3500),
      tax_years: safeDisplay(body.taxYears || '', 200),
      income_types: safeDisplay(body.incomeTypes || '', 400),
      state_city_issues: safeDisplay(body.stateCityIssues || '', 500),
      utm_source: safeDisplay(body.utm_source || '', 100),
      utm_medium: safeDisplay(body.utm_medium || '', 100),
      utm_campaign: safeDisplay(body.utm_campaign || '', 140),
      utm_content: safeDisplay(body.utm_content || '', 140),
      utm_term: safeDisplay(body.utm_term || '', 140),
      landing_page: safeDisplay(body.landing_page || '', 220),
      conversion_intent: safeDisplay(body.conversion_intent || body.pathway || '', 120),
      referral_code: lockedReferralCode,
      helper_code: lockedReferralCode,
      client_consent: { ...preliminaryConsent, validation: consentCheck },
      consent_status: 'accepted',
      upload_mode: uploadGate.upload_mode || 'no_files',
      upload_policy_status: uploadGate.policy ? (uploadGate.policy.accept_live_sensitive_documents ? 'live_sensitive_enabled' : 'redacted_sample_or_no_uploads_only') : '',
      documents: docs,
      document_count: docs.length,
      ...analysis
    };
    taxCase.field_fill_plan = buildFieldFillPlan(taxCase, taxCase.documents || []);
    taxCase.document_binder = workpaperBinderForCase(taxCase, taxCase.documents || []);
    taxCase.document_readiness_score = taxCase.field_fill_plan.readiness_score;
    taxCase.extraction_summary = summarizeCaseExtraction(taxCase.documents || []);
    taxCase.review_plan = buildReviewPlan(taxCase);
    taxCase.review_readiness_score = taxCase.review_plan.readinessScore;
    taxCase.review_recommended_product = taxCase.review_plan.recommendedProduct;
    taxCase.action_plan = buildCaseActionPlan(taxCase);
    taxCase.client_readiness = buildCaseClientReadiness(taxCase);
    taxCase.intake_quality_gate = intakeQualityGate;
    taxCase.service_fit = chooseServiceFit(taxCase);
    taxCase.client_journey = buildClientJourney(taxCase);
    taxCase.next_questions = taxCase.client_journey.next_questions;
    taxCase.ai_summary = await runAiSummary(taxCase);
    taxCase.customer_status_copy = buildCustomerStatusCopy(taxCase);
    const saved = store.insert('cases', taxCase);
    store.insert('service_fit_events', { id: `fit_${uuidv4()}`, case_id: saved.id, recommended_service_key: saved.service_fit && saved.service_fit.recommended_service ? saved.service_fit.recommended_service.key : '', reason: saved.service_fit ? saved.service_fit.reason : '', intake_quality_score: intakeQualityGate.score });
    store.insert('client_journey_events', { id: `journey_${uuidv4()}`, case_id: saved.id, current_step: saved.client_journey ? saved.client_journey.current_step : 0, blocker_count: saved.client_journey ? saved.client_journey.blockers.length : 0 });
    store.insert('client_acknowledgments', {
      id: `ack_${uuidv4()}`,
      case_id: saved.id,
      user_id: user ? user.id : '',
      ...preliminaryConsent,
      ip_hash: hashForAudit(String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()),
      user_agent_summary: safeDisplay(req.headers['user-agent'] || '', 180)
    });
    store.addEvent('case_created', { case_id: saved.id, pathway: saved.pathway, risk_level: saved.risk_level, referral: Boolean(saved.referral_code), document_count: docs.length, consent_recorded: true, recommended_service_key: saved.service_fit && saved.service_fit.recommended_service ? saved.service_fit.recommended_service.key : '', intake_quality_score: intakeQualityGate.score, free_service_status: freeEligibility.status, free_completion_released: freeEligibility.free_completion_currently_released, free_work_preserved: true }, req);
    await sendCaseTransactionalEmail(saved, 'intake_saved', `/dashboard.html?case=${encodeURIComponent(saved.id)}`, req, { pathway: saved.pathway, document_count: docs.length });
    res.json({ ok: true, case: publicCaseSummary(saved) });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get('/api/cases', requireUser, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at && (c.user_id === req.user.id || String(c.email || '').toLowerCase() === String(req.user.email || '').toLowerCase()));
  res.json({ ok: true, cases: cases.map(publicCaseSummary) });
});

app.get('/api/cases/:id', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, case: publicCaseSummary(c), documents: c.documents || [], field_fill_plan: c.field_fill_plan || buildFieldFillPlan(c, c.documents || []), document_binder: c.document_binder || workpaperBinderForCase(c, c.documents || []), messages: store.list('messages', (m) => m.case_id === c.id && !m.deleted_at) });
});

app.post('/api/cases/:id/free-eligibility', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || !userCanAccessCase(req.user, c)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const result = evaluateFreeEligibility({
    taxYear: req.body.taxYear || String(c.tax_years || '').match(/20\d{2}/)?.[0] || 2025,
    state: req.body.state || (/new york|\bny\b|nyc/i.test(String(c.state_city_issues || '')) ? 'NY' : ''),
    residenceStatus: req.body.residenceStatus || req.body.residency || '',
    city: req.body.city || req.body.cityResidence || c.state_city_issues || '',
    incomeTypes: req.body.incomeTypes || c.income_types || '',
    requestedHumanHelp: req.body.requestedHumanHelp,
    selfEmployed: req.body.selfEmployed,
    amended: req.body.amended !== undefined ? req.body.amended : c.pathway === 'past-return-review',
    priorYear: req.body.priorYear,
    cityStatusChanged: req.body.cityStatusChanged,
    nycEmployeeNonresident: req.body.nycEmployeeNonresident,
    yonkersNonresidentIncome: req.body.yonkersNonresidentIncome,
    issueType: req.body.issueType || c.pathway || '',
    description: req.body.description || c.description || '',
    riskFlags: req.body.riskFlags || (c.flags || []).map((flag) => flag.key || flag.label || '').join(' ')
  }, process.env);
  const updated = store.update('cases', c.id, { free_service_version: FREE_SERVICE_VERSION, free_eligibility: result, free_service_status: result.status, free_work_preserved: true, state_local_free_treatment: result.state_local_treatment, free_eligibility_checked_at: new Date().toISOString() });
  store.addEvent('case_free_eligibility_checked', { case_id: c.id, status: result.status, readiness: result.readiness, route: result.route, paid_upgrade_selected_or_required: result.paid_upgrade_selected_or_required }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(updated || c), free_eligibility: result });
});

app.get('/api/cases/:id/action-plan', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const actionPlan = buildCaseActionPlan(c);
  const updated = store.update('cases', c.id, { action_plan: actionPlan, action_plan_updated_at: new Date().toISOString() });
  store.addEvent('case_action_plan_generated', { case_id: c.id, matched_playbooks: actionPlan.matched_playbooks.map((p) => p.key) }, req);
  res.json({ ok: true, case: publicCaseSummary(updated || c), action_plan: actionPlan });
});

app.get('/api/cases/:id/client-readiness', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const clientReadiness = buildCaseClientReadiness(c);
  const updated = store.update('cases', c.id, { client_readiness: clientReadiness, client_readiness_updated_at: new Date().toISOString() });
  store.addEvent('case_client_readiness_checked', { case_id: c.id, ready_for_paid_review_request: clientReadiness.ready_for_paid_review_request, blocker_count: clientReadiness.blockers.length }, req);
  res.json({ ok: true, case: publicCaseSummary(updated || c), client_readiness: clientReadiness });
});

app.get('/api/cases/:id/client-journey', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const clientJourney = buildClientJourney(c);
  const serviceFit = chooseServiceFit(c);
  const updated = store.update('cases', c.id, { client_journey: clientJourney, service_fit: serviceFit, next_questions: clientJourney.next_questions, client_journey_updated_at: new Date().toISOString() });
  store.insert('client_journey_events', { id: `journey_${uuidv4()}`, case_id: c.id, current_step: clientJourney.current_step, blocker_count: clientJourney.blockers.length, warning_count: clientJourney.warnings.length, actor_user_id: req.user.id });
  store.addEvent('case_client_journey_checked', { case_id: c.id, current_step: clientJourney.current_step, recommended_service_key: serviceFit.recommended_service.key, blocker_count: clientJourney.blockers.length }, req);
  res.json({ ok: true, case: publicCaseSummary(updated || c), client_journey: clientJourney, service_fit: serviceFit });
});


app.get('/api/cases/:id/simple-status', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const simpleStatus = buildSimpleCaseStatus(c);
  store.addEvent('case_simple_status_viewed', { case_id: c.id, plain_status: simpleStatus.plain_status, blocker_count: simpleStatus.blockers.length }, req);
  res.json({ ok: true, case: publicCaseSummary(c), simple_status: simpleStatus });
});

app.get('/api/cases/:id/customer-status-copy', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const customerStatus = buildCustomerStatusCopy(c);
  store.addEvent('case_customer_status_copy_viewed', { case_id: c.id, label: customerStatus.label }, req);
  res.json({ ok: true, case: publicCaseSummary(c), customer_status: customerStatus });
});

app.get('/api/cases/:id/form-completion-plan/:formNumber', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const sourceRecord = req.query.source_record_id ? store.find('official_form_sources', (src) => src.id === req.query.source_record_id && !src.deleted_at) : null;
  const officialForm = req.query.official_form_id ? store.find('official_forms', (form) => form.id === req.query.official_form_id && !form.deleted_at) : null;
  const answers = c.form_answers && c.form_answers[normalizeFormNumber(req.params.formNumber)] ? c.form_answers[normalizeFormNumber(req.params.formNumber)] : (c.form_answers || c.intake_answers || {});
  const plan = buildFormCompletionPlan({ formNumber: req.params.formNumber, answers, taxCase: c, sourceRecord, officialForm });
  store.addEvent('case_form_completion_plan_viewed', { case_id: c.id, form_number: normalizeFormNumber(req.params.formNumber), print_ready_draft_allowed: Boolean(plan.output_gate && plan.output_gate.print_ready_draft_allowed) }, req);
  res.status(plan.ok ? 200 : 404).json({ ok: plan.ok, version: APP_VERSION, case: publicCaseSummary(c), plan });
});

app.post('/api/cases/:id/form-completion-plan/:formNumber', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const body = req.body || {};
  const formNumber = normalizeFormNumber(req.params.formNumber);
  const currentAnswers = c.form_answers || {};
  const priorForForm = currentAnswers[formNumber] || {};
  const mergedAnswers = { ...priorForForm, ...(body.answers || body) };
  const updatedAnswers = { ...currentAnswers, [formNumber]: mergedAnswers };
  const sourceRecord = body.source_record_id ? store.find('official_form_sources', (src) => src.id === body.source_record_id && !src.deleted_at) : null;
  const officialForm = body.official_form_id ? store.find('official_forms', (form) => form.id === body.official_form_id && !form.deleted_at) : null;
  const plan = buildFormCompletionPlan({ formNumber, answers: mergedAnswers, taxCase: c, sourceRecord, officialForm });
  const updated = store.update('cases', c.id, { form_answers: updatedAnswers, [`form_completion_${formNumber.replace(/[^A-Z0-9]+/g, '_').toLowerCase()}`]: plan, form_completion_updated_at: new Date().toISOString() });
  store.addEvent('case_form_completion_plan_generated', { case_id: c.id, form_number: formNumber, missing_required_count: plan.interview_status ? plan.interview_status.missing_required_count : 0, print_ready_draft_allowed: Boolean(plan.output_gate && plan.output_gate.print_ready_draft_allowed) }, req);
  res.status(plan.ok ? 200 : 404).json({ ok: plan.ok, version: APP_VERSION, case: publicCaseSummary(updated || c), plan });
});





app.get('/api/platform/refund-efile-bank-product-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildRefundBankProductReadiness(), policy: REFUND_BANK_PRODUCT_POLICY });
});

app.get('/api/platform/user-experience-refinement', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildExperiencePolishAudit({ store, version: APP_VERSION }) });
});

app.get('/api/platform/role-based-start-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, start_map: buildRoleBasedStartMap() });
});

app.get('/api/platform/dashboard-ux-guidance', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guidance: buildDashboardUxGuidance() });
});

app.get('/api/platform/staff-ux-guidance', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guidance: buildStaffUxGuidance({ store }) });
});

app.get('/api/platform/public-language-safety-matrix', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, matrix: buildPublicLanguageSafetyMatrix() });
});

app.get('/api/platform/spanish-language-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildSpanishLanguageAudit({ version: APP_VERSION }) });
});

app.get('/api/platform/spanish-public-start-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, start_map: buildSpanishPublicStartMap() });
});

app.get('/api/platform/spanish-staff-guidance', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guidance: buildSpanishStaffGuidance() });
});

app.get('/api/platform/spanish-marketing-copy-matrix', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, matrix: buildSpanishMarketingCopyMatrix() });
});



app.get('/api/platform/full-platform-polish-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildFullPlatformPolishAudit({ version: APP_VERSION }) });
});

app.get('/api/platform/customer-language-polish-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: buildCustomerLanguagePolishChecklist() });
});

app.get('/api/platform/public-journey-polish-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, map: buildPublicJourneyPolishMap() });
});

app.get('/api/platform/staff-dashboard-polish-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, map: buildStaffDashboardPolishMap() });
});

app.get('/api/platform/sitewide-safe-copy-matrix', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, matrix: buildSitewideSafeCopyMatrix() });
});


app.get('/api/platform/non-form-platform-readiness-closeout', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, closeout: buildNonFormPlatformReadinessCloseout({ version: APP_VERSION }) });
});

app.get('/api/platform/no-more-form-buildout-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: NO_MORE_FORMS_WITHOUT_OFFICIAL_PDF_POLICY });
});

app.get('/api/platform/official-pdf-intake-infrastructure', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, infrastructure: buildOfficialPdfIntakeInfrastructure({ store }) });
});

app.get('/api/platform/upload-safety-readiness-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildUploadSafetyReadinessAudit() });
});

app.get('/api/platform/deployment-readiness-closeout', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, closeout: buildDeploymentReadinessCloseout() });
});

app.get('/api/platform/spanish-parity-next-polish', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, polish: buildSpanishParityNextPolish() });
});



app.get('/api/platform/data-continuity-safeguards', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildDataContinuityAudit({ store, env: process.env }) });
});

app.get('/api/platform/persistence-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildPersistenceReadiness({ store, env: process.env }) });
});

app.get('/api/platform/save-resume-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildSaveResumeReadiness({ store }) });
});

app.get('/api/platform/deployment-data-preservation-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: buildDeploymentDataPreservationChecklist({ store, env: process.env }) });
});

app.get('/api/platform/release-continuity-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildReleaseContinuityAudit({ store, env: process.env }) });
});

app.get('/api/platform/homepage-stability-rule', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, rule: HOMEPAGE_STABILITY_RULE });
});

app.get('/api/platform/save-resume-continuity-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, map: SAVE_RESUME_CONTINUITY_MAP });
});

app.get('/api/platform/deployment-safe-release-gates', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, gates: RELEASE_DATA_PRESERVATION_GATES, sequence: DEPLOYMENT_RELEASE_CHECK_SEQUENCE });
});

app.get('/api/platform/payment-quote-preservation-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: QUOTE_PAYMENT_PRESERVATION });
});

app.get('/api/professional/work-progress/drafts', requireStaff, (req, res) => {
  const staffId = (req.staff || {}).id || '';
  const role = String((req.staff || {}).role || '').toLowerCase();
  const drafts = store.list('professional_work_drafts', (d) => !d.deleted_at && (role === 'admin' || role === 'owner' || !staffId || d.staff_id === staffId));
  res.json({ ok: true, version: APP_VERSION, drafts });
});

app.post('/api/professional/work-progress/drafts', requireStaff, (req, res) => {
  const payload = buildProfessionalWorkDraftPayload({ staff: req.staff || {}, body: req.body || {} });
  const draft = store.insert('professional_work_drafts', payload);
  store.addEvent('professional_work_draft_saved', { draft_id: draft.id, case_id: draft.case_id, workflow: draft.workflow, progress_percent: draft.progress_percent }, req);
  res.json({ ok: true, version: APP_VERSION, draft, message: 'Professional work draft saved. Staff/accountant/CPA/professional review progress should survive deployments and be resumed from the staff workflow.' });
});

app.get('/api/staff/release-continuity-board', requireStaff, (req, res) => {
  res.json({
    ok: true,
    version: APP_VERSION,
    audit: buildReleaseContinuityAudit({ store, env: process.env }),
    release_checks: store.list('release_integrity_checks').slice(0, 50),
    quote_payment_checks: store.list('quote_payment_preservation_checks').slice(0, 50),
    professional_work_drafts: store.list('professional_work_drafts', (d) => !d.deleted_at).slice(0, 50)
  });
});

app.post('/api/staff/release-continuity-check', requireStaff, (req, res) => {
  const result = recordReleaseContinuityCheck({ store, staff: req.staff || {}, body: req.body || {}, req });
  res.json({ ok: true, version: APP_VERSION, ...result });
});

app.post('/api/staff/quote-payment-preservation-check', requireStaff, (req, res) => {
  const record = recordQuotePaymentPreservationCheck({ store, staff: req.staff || {}, body: req.body || {}, req });
  res.json({ ok: true, version: APP_VERSION, record, checklist: QUOTE_PAYMENT_PRESERVATION });
});

app.get('/api/work-progress/drafts', requireUser, (req, res) => {
  const drafts = store.list('work_progress_drafts', (d) => !d.deleted_at && d.user_id === req.user.id);
  res.json({ ok: true, version: APP_VERSION, drafts: drafts.map(publicDraft) });
});

app.post('/api/work-progress/drafts', requireUser, (req, res) => {
  const payload = buildDraftPayload({ user: req.user, body: req.body || {} });
  const draft = store.insert('work_progress_drafts', payload);
  store.addEvent('work_progress_draft_saved', { draft_id: draft.id, workflow: draft.workflow, case_id: draft.case_id, progress_percent: draft.progress_percent }, req);
  res.json({ ok: true, version: APP_VERSION, draft: publicDraft(draft), message: 'Draft progress saved. You can stop and resume from the dashboard without losing what you entered.' });
});

app.get('/api/work-progress/drafts/:id', requireUser, (req, res) => {
  const draft = store.find('work_progress_drafts', (d) => d.id === req.params.id && !d.deleted_at && d.user_id === req.user.id);
  if (!draft) return res.status(404).json({ ok: false, error: 'Draft not found.' });
  res.json({ ok: true, version: APP_VERSION, draft: publicDraft(draft) });
});

app.patch('/api/work-progress/drafts/:id', requireUser, (req, res) => {
  const existing = store.find('work_progress_drafts', (d) => d.id === req.params.id && !d.deleted_at && d.user_id === req.user.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'Draft not found.' });
  const payload = buildDraftPayload({ user: req.user, body: req.body || {}, existing });
  const updated = store.update('work_progress_drafts', existing.id, payload);
  store.addEvent('work_progress_draft_updated', { draft_id: updated.id, workflow: updated.workflow, case_id: updated.case_id, progress_percent: updated.progress_percent }, req);
  res.json({ ok: true, version: APP_VERSION, draft: publicDraft(updated), message: 'Draft progress updated.' });
});

app.post('/api/cases/:id/progress-save', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || !userCanAccessCase(req.user, c)) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const draftPayload = buildDraftPayload({ user: req.user, body: { ...(req.body || {}), case_id: c.id, workflow: (req.body && req.body.workflow) || c.pathway || 'case-progress' } });
  const progress = store.insert('case_progress_saves', {
    ...draftPayload,
    case_id: c.id,
    case_status_at_save: c.status || '',
    payment_status_at_save: c.payment_status || '',
    assigned_professional_id_at_save: c.assigned_professional_id || ''
  });
  const caseProgress = {
    last_progress_save_id: progress.id,
    last_progress_saved_at: progress.last_saved_at,
    last_progress_section: progress.last_completed_section,
    progress_percent: progress.progress_percent,
    save_resume_status: 'saved_resume_available'
  };
  const updated = store.update('cases', c.id, caseProgress);
  store.addEvent('case_progress_saved', { case_id: c.id, progress_id: progress.id, workflow: progress.workflow, progress_percent: progress.progress_percent }, req);
  res.json({ ok: true, version: APP_VERSION, progress: publicDraft(progress), case: publicCaseSummary(updated), message: 'Case progress saved. The user, staff, and assigned professionals should be able to resume this work after a pause or deployment.' });
});

app.post('/api/staff/deployment-data-check', requireStaff, (req, res) => {
  const readiness = buildPersistenceReadiness({ store, env: process.env });
  const check = store.insert('deployment_data_checks', {
    actor_id: req.staff.id,
    actor_role: req.staff.role || 'staff',
    status: String((req.body && req.body.status) || 'recorded').slice(0, 80),
    release_version: APP_VERSION,
    note: String((req.body && req.body.note) || '').slice(0, 1000),
    readiness
  });
  store.addEvent('deployment_data_check_recorded', { check_id: check.id, status: check.status, managed_database_configured: readiness.managed_database_configured, secure_object_storage_configured: readiness.secure_object_storage_configured }, req);
  res.json({ ok: true, version: APP_VERSION, check, readiness });
});

app.get('/api/platform/continuity-polish-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildContinuityPolishAudit({ version: APP_VERSION }) });
});

app.get('/api/platform/customer-flow-quality-gate', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, quality_gate: CUSTOMER_FLOW_QUALITY_GATE });
});

app.get('/api/platform/staff-daily-operating-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, operating_map: STAFF_DAILY_OPERATING_MAP });
});

app.get('/api/platform/pricing-message-alignment', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, pricing_alignment: PRICING_MESSAGE_ALIGNMENT });
});

app.get('/api/platform/spanish-parity-action-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, spanish_parity: SPANISH_PARITY_ACTION_PLAN });
});

app.get('/api/platform/marketing-safety-review', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, marketing_safety: MARKETING_SAFETY_REVIEW });
});

app.get('/api/platform/official-pdf-readiness-ladder', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness_ladder: OFFICIAL_PDF_READINESS_LADDER });
});

app.get('/api/platform/deployment-smoke-test-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, smoke_test_plan: DEPLOYMENT_SMOKE_TEST_PLAN });
});

app.get('/api/platform/prior-return-review-marketing-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildPriorReturnReviewMarketingAudit(), feature: PRIOR_RETURN_REVIEW_MARKETING });
});

app.get('/api/platform/prior-return-review-marketing-copy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, copy: buildPriorReturnReviewMarketingCopy() });
});

app.get('/api/platform/prior-return-review-dashboard-guidance', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guidance: buildPriorReturnReviewDashboardGuidance() });
});

app.get('/api/platform/public-start-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, start_map: buildPublicStartMap() });
});

app.get('/api/platform/unified-start-readiness-audit', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, audit: buildUnifiedStartReadinessAudit() });
});

app.post('/api/tax/personal-filing-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, summary: buildPersonalFilingReadiness(req.body || {}) });
});

app.post('/api/tax/business-filing-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, summary: buildBusinessFilingReadiness(req.body || {}) });
});

app.post('/api/tax/prior-year-amendment-opportunity', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, summary: buildAmendmentOpportunitySummary(req.body || {}) });
});

app.post('/api/tax/free-truth-check-summary', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, summary: buildTruthCheckSummary(req.body || {}) });
});

app.post('/api/staff/tax-intake-queue-preview', requireStaff, (req, res) => {
  const analysis = analyzeCase(req.body || {});
  res.json({ ok: true, version: APP_VERSION, queue_record: buildStaffQueueRecord(req.body || {}, analysis) });
});



function appealsAbatementOutputOptions(body = {}) {
  return {
    official_pdf_qa_passed: body.official_pdf_qa_passed === true || body.official_pdf_qa_passed === 'true',
    client_values_verified: body.client_values_verified === true || body.client_values_verified === 'true',
    professional_release_recorded: body.professional_release_recorded === true || body.professional_release_recorded === 'true',
    staff_final_release_approved: body.staff_final_release_approved === true || body.staff_final_release_approved === 'true',
    production_sensitive_gate_passed: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true'
  };
}

function registerAppealsAbatementRoutes(formNumber) {
  app.get(`/api/tax/forms/${formNumber}/official-output-readiness`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, readiness: buildAppealsAbatementOutputReadiness(formNumber, { store }), source: IRS_APPEALS_ABATEMENT_SOURCES[formNumber], policy: APPEALS_ABATEMENT_POLICY });
  });

  app.get(`/api/tax/forms/${formNumber}/field-map`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, field_map: buildAppealsAbatementFieldMapReport(formNumber) });
  });

  app.get(`/api/tax/forms/${formNumber}/organizer-schema`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, schema: buildAppealsAbatementOrganizerSchema(formNumber) });
  });

  app.get(`/api/tax/forms/${formNumber}/sample-cases`, (req, res) => {
    res.json({ ok: true, version: APP_VERSION, samples: buildAppealsAbatementSampleCases(formNumber) });
  });

  app.post(`/api/tax/forms/${formNumber}/completion-plan`, (req, res) => {
    const body = req.body || {};
    const plan = buildAppealsAbatementCompletionPlan(formNumber, body.answers || body, appealsAbatementOutputOptions(body));
    store.addEvent(`form_${formNumber}_completion_plan_generated`, { missing_count: plan.validation.missing.length, error_count: plan.validation.errors.length, release_status: plan.output_gate.current_status }, req);
    res.json({ ok: true, version: APP_VERSION, plan });
  });

  app.post(`/api/tax/forms/${formNumber}/sample-fill-audit`, (req, res) => {
    const body = req.body || {};
    const audit = buildAppealsAbatementSampleFillAudit(formNumber, body.answers || body, appealsAbatementOutputOptions(body));
    store.addEvent(`form_${formNumber}_sample_fill_audit_generated`, { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
    res.json({ ok: true, version: APP_VERSION, audit });
  });

  app.post(`/api/tax/forms/${formNumber}/verification-sheet`, (req, res) => {
    const body = req.body || {};
    const sheet = buildAppealsAbatementVerificationSheet(formNumber, body.answers || body, appealsAbatementOutputOptions(body));
    res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
  });

  app.post(`/api/tax/forms/${formNumber}/draft-pdf`, async (req, res) => {
    try {
      const body = req.body || {};
      const buffer = await createAppealsAbatementDraftPdfBuffer(formNumber, body.answers || body, appealsAbatementOutputOptions(body));
      store.addEvent(`form_${formNumber}_draft_pdf_generated`, { mode: 'sample_or_internal_draft', byte_length: buffer.length }, req);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-irs-${formNumber}-organizer-qa-packet.pdf"`);
      res.send(buffer);
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });
}

['843', '9423', '12153'].forEach(registerAppealsAbatementRoutes);

function authOutputOptions(body = {}) {
  return {
    clientVerified: body.client_verified === true || body.client_verified === 'true',
    staffReleased: body.staff_released === true || body.staff_released === 'true' || body.professional_released === true || body.professional_released === 'true',
    productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true',
    signatureControlsApproved: process.env.AUTHORIZATION_SIGNATURE_CONTROLS_APPROVED === 'true'
  };
}

app.get('/api/tax/forms/2848/official-output-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildAuthorizationOutputReadiness('2848', { store }), source: IRS_AUTHORIZATION_SOURCES['2848'], policy: AUTHORIZATION_OUTPUT_POLICY });
});

app.get('/api/tax/forms/2848/field-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, field_map: buildAuthorizationFieldMapReport('2848') });
});

app.get('/api/tax/forms/2848/organizer-schema', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, schema: buildAuthorizationOrganizerSchema('2848') });
});

app.get('/api/tax/forms/2848/sample-cases', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, samples: buildAuthorizationSampleCases('2848') });
});

app.post('/api/tax/forms/2848/completion-plan', (req, res) => {
  const body = req.body || {};
  const plan = buildAuthorizationCompletionPlan('2848', body.answers || body, authOutputOptions(body));
  store.addEvent('form_2848_completion_plan_generated', { missing_count: plan.validation.missing.length, error_count: plan.validation.errors.length, release_status: plan.output_gate.current_status }, req);
  res.json({ ok: true, version: APP_VERSION, plan });
});

app.post('/api/tax/forms/2848/sample-fill-audit', (req, res) => {
  const body = req.body || {};
  const audit = buildAuthorizationSampleFillAudit('2848', body.answers || body, authOutputOptions(body));
  store.addEvent('form_2848_sample_fill_audit_generated', { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
  res.json({ ok: true, version: APP_VERSION, audit });
});

app.post('/api/tax/forms/2848/verification-sheet', (req, res) => {
  const body = req.body || {};
  const sheet = buildAuthorizationVerificationSheet('2848', body.answers || body, authOutputOptions(body));
  res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
});

app.post('/api/tax/forms/2848/draft-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const buffer = await createAuthorizationDraftPdfBuffer('2848', body.answers || body, authOutputOptions(body));
    store.addEvent('form_2848_draft_pdf_generated', { mode: 'sample_or_internal_draft', byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-2848-organizer-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/tax/forms/8821/official-output-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: buildAuthorizationOutputReadiness('8821', { store }), source: IRS_AUTHORIZATION_SOURCES['8821'], policy: AUTHORIZATION_OUTPUT_POLICY });
});

app.get('/api/tax/forms/8821/field-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, field_map: buildAuthorizationFieldMapReport('8821') });
});

app.get('/api/tax/forms/8821/organizer-schema', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, schema: buildAuthorizationOrganizerSchema('8821') });
});

app.get('/api/tax/forms/8821/sample-cases', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, samples: buildAuthorizationSampleCases('8821') });
});

app.post('/api/tax/forms/8821/completion-plan', (req, res) => {
  const body = req.body || {};
  const plan = buildAuthorizationCompletionPlan('8821', body.answers || body, authOutputOptions(body));
  store.addEvent('form_8821_completion_plan_generated', { missing_count: plan.validation.missing.length, error_count: plan.validation.errors.length, release_status: plan.output_gate.current_status }, req);
  res.json({ ok: true, version: APP_VERSION, plan });
});

app.post('/api/tax/forms/8821/sample-fill-audit', (req, res) => {
  const body = req.body || {};
  const audit = buildAuthorizationSampleFillAudit('8821', body.answers || body, authOutputOptions(body));
  store.addEvent('form_8821_sample_fill_audit_generated', { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
  res.json({ ok: true, version: APP_VERSION, audit });
});

app.post('/api/tax/forms/8821/verification-sheet', (req, res) => {
  const body = req.body || {};
  const sheet = buildAuthorizationVerificationSheet('8821', body.answers || body, authOutputOptions(body));
  res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
});

app.post('/api/tax/forms/8821/draft-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const buffer = await createAuthorizationDraftPdfBuffer('8821', body.answers || body, authOutputOptions(body));
    store.addEvent('form_8821_draft_pdf_generated', { mode: 'sample_or_internal_draft', byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-8821-organizer-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/tax/forms/433-f/official-output-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: build433FOutputReadiness({ store }), source: IRS_433F_OFFICIAL_SOURCE, policy: IRS_433F_OUTPUT_POLICY });
});

app.get('/api/tax/forms/433-f/field-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, field_map: build433FFieldMapReport() });
});

app.get('/api/tax/forms/433-f/organizer-schema', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, schema: build433FOrganizerSchema() });
});

app.get('/api/tax/forms/433-f/sample-cases', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, samples: build433FSampleCases() });
});

app.post('/api/tax/forms/433-f/completion-plan', (req, res) => {
  const body = req.body || {};
  const sourceRecord = body.source_record_id ? store.find('official_form_sources', (src) => src.id === body.source_record_id && !src.deleted_at) : null;
  const officialForm = body.official_form_id ? store.find('official_forms', (form) => form.id === body.official_form_id && !form.deleted_at) : null;
  const plan = build433FCompletionPlan(body.answers || body, { sourceRecord, officialForm, clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true', productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' });
  store.addEvent('form_433f_completion_plan_generated', { organizer_complete: Boolean(plan.organizer_status && plan.organizer_status.client_can_complete_organizer_now), missing_count: plan.validation ? plan.validation.missing.length : 0, official_client_output_allowed: Boolean(plan.output_gate && plan.output_gate.official_client_output_allowed) }, req);
  res.status(plan.ok ? 200 : 400).json({ ok: plan.ok, version: APP_VERSION, plan });
});

app.post('/api/tax/forms/433-f/sample-fill-audit', (req, res) => {
  const body = req.body || {};
  const audit = build433FSampleFillAudit(body.answers || body, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true', productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' });
  store.addEvent('form_433f_sample_fill_audit_generated', { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
  res.json({ ok: true, version: APP_VERSION, audit });
});

app.post('/api/tax/forms/433-f/verification-sheet', (req, res) => {
  const body = req.body || {};
  const sheet = build433FVerificationSheet(body.answers || body, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true', productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' });
  res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
});

app.post('/api/tax/forms/433-f/draft-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const buffer = await create433FDraftPdfBuffer(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true', productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' });
    store.addEvent('form_433f_draft_pdf_generated', { mode: 'organizer_or_internal_qa_packet', byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-433-f-organizer-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/433-f/verification-sheet', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['433-F'] ? c.form_answers['433-F'] : (c.form_answers || c.intake_answers || {});
  const sheet = build433FVerificationSheet(answers, { productionSensitiveGate: process.env.ALLOW_LIVE_SENSITIVE_UPLOADS === 'true' && process.env.ACCEPT_LIVE_SENSITIVE_DOCUMENTS === 'true' });
  store.addEvent('case_433f_verification_sheet_viewed', { case_id: c.id, blocked_count: sheet.blocked_reasons.length }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), verification_sheet: sheet });
});

app.get('/api/tax/forms/9465/official-output-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: build9465OutputReadiness({ store }), source: IRS_9465_OFFICIAL_SOURCE, policy: IRS_9465_OUTPUT_POLICY });
});

app.get('/api/tax/forms/9465/field-map', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, field_map: build9465FieldMapReport() });
});

app.get('/api/tax/forms/9465/sample-cases', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, samples: build9465SampleCases() });
});

app.post('/api/tax/forms/9465/completion-plan', (req, res) => {
  const body = req.body || {};
  const sourceRecord = body.source_record_id ? store.find('official_form_sources', (src) => src.id === body.source_record_id && !src.deleted_at) : null;
  const officialForm = body.official_form_id ? store.find('official_forms', (form) => form.id === body.official_form_id && !form.deleted_at) : null;
  const plan = build9465CompletionPlan(body.answers || body, { sourceRecord, officialForm, clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
  store.addEvent('form_9465_completion_plan_generated', { missing_count: plan.validation.missing.length, error_count: plan.validation.errors.length, release_status: plan.output_gate.release_status }, req);
  res.status(plan.ok ? 200 : 400).json({ ok: plan.ok, version: APP_VERSION, plan });
});

app.post('/api/tax/forms/9465/sample-fill-audit', (req, res) => {
  const body = req.body || {};
  const audit = build9465SampleFillAudit(body.answers || body, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
  store.addEvent('form_9465_sample_fill_audit_generated', { print_ready: Boolean(audit.print_ready), qa_count: audit.qa.length }, req);
  res.json({ ok: true, version: APP_VERSION, audit });
});

app.post('/api/tax/forms/9465/verification-sheet', (req, res) => {
  const body = req.body || {};
  const sheet = build9465VerificationSheet(body.answers || body, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
  res.json({ ok: true, version: APP_VERSION, verification_sheet: sheet });
});

app.post('/api/tax/forms/9465/draft-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const buffer = await create9465DraftPdfBuffer(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
    store.addEvent('form_9465_draft_pdf_generated', { mode: 'sample_or_internal_draft', byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-draft-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/verification-sheet', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const sheet = build9465VerificationSheet(answers, {});
  store.addEvent('case_9465_verification_sheet_viewed', { case_id: c.id, release_status: sheet.release_status }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), verification_sheet: sheet });
});

app.post('/api/cases/:id/forms/9465/draft-pdf', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const body = req.body || {};
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(body.answers || {}) };
    const plan = build9465CompletionPlan(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
    if (!plan.output_gate.sample_or_internal_draft_allowed) return res.status(400).json({ ok: false, error: '9465 draft package is blocked until validation errors are resolved.', plan });
    const buffer = await create9465DraftPdfBuffer(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
    store.addEvent('case_9465_draft_pdf_generated', { case_id: c.id, release_status: plan.output_gate.release_status, byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-draft-qa-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.post('/api/staff/forms/9465/qa-status', requireStaff, (req, res) => {
  const record = record9465QaStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_qa_status_recorded', { status: record.status, client_output_allowed: Boolean(record.client_output_allowed), staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, qa_status: record, readiness: build9465OutputReadiness({ store }) });
});

app.get('/api/tax/forms/9465/pdf-capture-readiness', (req, res) => {
  const readiness = build9465PdfCaptureReadiness(store);
  res.json({ ok: true, version: APP_VERSION, readiness, profile: IRS_9465_CAPTURE_PROFILE, policy: IRS_9465_VISUAL_QA_POLICY });
});

app.get('/api/tax/forms/9465/visual-field-qa-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, visual_qa_plan: build9465VisualFieldQaPlan() });
});

app.post('/api/admin/forms/9465/seed-official-source', adminGuard, (req, res) => {
  const result = ensure9465OfficialSource(store, { id: 'admin-token' });
  store.addEvent('form_9465_official_source_seeded', { created: Boolean(result.created), source_id: result.source && result.source.id }, req);
  res.json({ ok: true, version: APP_VERSION, ...result, capture_readiness: build9465PdfCaptureReadiness(store) });
});

app.get('/api/staff/forms/9465/captured-pdf-inspection', requireStaff, (req, res) => {
  const inspection = inspectCaptured9465Pdf(store);
  store.addEvent('form_9465_captured_pdf_inspected', { status: inspection.status, ok: Boolean(inspection.ok) }, req);
  res.json({ ok: true, version: APP_VERSION, inspection, readiness: build9465PdfCaptureReadiness(store) });
});

app.post('/api/tax/forms/9465/visual-sample-qa', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const plan = build9465CompletionPlan(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
  const qa = build9465VisualSampleQa(answers, plan);
  store.addEvent('form_9465_visual_sample_qa_generated', { checks: qa.checks.length, final_client_output_ready: Boolean(qa.final_client_output_ready) }, req);
  res.json({ ok: true, version: APP_VERSION, completion_plan: plan, visual_sample_qa: qa });
});

app.post('/api/tax/forms/9465/visual-qa-packet', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const plan = build9465CompletionPlan(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
    const readiness = build9465PdfCaptureReadiness(store);
    const visualPlan = build9465VisualFieldQaPlan();
    const sampleQa = build9465VisualSampleQa(answers, plan);
    const buffer = await create9465VisualQaPacketBuffer({ readiness, visualPlan, sampleQa });
    store.addEvent('form_9465_visual_qa_packet_generated', { byte_length: buffer.length, release_status: plan.output_gate.release_status }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-visual-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/staff/forms/9465/visual-qa-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465VisualQaBoard(store), readiness: build9465PdfCaptureReadiness(store) });
});

app.post('/api/staff/forms/9465/visual-qa-status', requireStaff, (req, res) => {
  const record = record9465VisualQaStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_visual_qa_status_recorded', { status: record.status, zone_key: record.zone_key, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, qa_status: record, board: build9465VisualQaBoard(store), readiness: build9465PdfCaptureReadiness(store) });
});

app.get('/api/tax/forms/9465/fill-engine-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: build9465FillEngineReadiness(store), policy: FORM_9465_FILL_ENGINE_POLICY, release_gates: FORM_9465_RELEASE_GATES });
});

app.get('/api/tax/forms/9465/overlay-template', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, overlay_template: build9465OverlayTemplate() });
});

app.post('/api/tax/forms/9465/fill-plan', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const fillPlan = build9465FillPlan(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
  store.addEvent('form_9465_fill_plan_generated', { fillable_in_sample: fillPlan.output_counts.fillable_in_sample, blocked: fillPlan.output_counts.blocked, final_output_allowed: false }, req);
  res.status(fillPlan.completion_plan && fillPlan.completion_plan.ok ? 200 : 400).json({ ok: Boolean(fillPlan.completion_plan && fillPlan.completion_plan.ok), version: APP_VERSION, fill_plan: fillPlan });
});

app.post('/api/tax/forms/9465/sample-filled-overlay-pdf', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const fillPlan = build9465FillPlan(answers, { clientVerified: body.client_verified === true || body.client_verified === 'true', professionalReleased: body.professional_released === true || body.professional_released === 'true' });
    const buffer = await create9465SampleFilledOverlayPdfBuffer({ answers, fillPlan });
    const record = record9465FillEngineStatus(store, { status: 'sample_overlay_generated', sample_case_key: body.sample_case_key || 'ad_hoc', notes: 'Internal Form 9465 sample overlay QA PDF generated. Not client final output.' }, { id: 'system' });
    store.addEvent('form_9465_sample_filled_overlay_pdf_generated', { byte_length: buffer.length, fillable_in_sample: fillPlan.output_counts.fillable_in_sample, qa_event_id: record.id }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-sample-filled-overlay-qa.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/fill-plan', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const fillPlan = build9465FillPlan(answers, {});
  store.addEvent('case_9465_fill_plan_viewed', { case_id: c.id, fillable_in_sample: fillPlan.output_counts.fillable_in_sample, final_output_allowed: false }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), fill_plan: fillPlan });
});

app.post('/api/cases/:id/forms/9465/sample-filled-overlay-pdf', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const body = req.body || {};
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(body.answers || {}) };
    const fillPlan = build9465FillPlan(answers, {});
    if (!fillPlan.output_gate.internal_sample_overlay_allowed) return res.status(400).json({ ok: false, error: '9465 sample overlay is blocked until validation errors are resolved.', fill_plan: fillPlan });
    const buffer = await create9465SampleFilledOverlayPdfBuffer({ answers, fillPlan });
    const record = record9465FillEngineStatus(store, { status: 'sample_overlay_generated', sample_case_key: c.id, notes: 'Case-level internal Form 9465 sample overlay QA PDF generated. Not client final output.' }, req.user || {});
    store.addEvent('case_9465_sample_filled_overlay_pdf_generated', { case_id: c.id, byte_length: buffer.length, qa_event_id: record.id }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-sample-filled-overlay-qa.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, error: error.message });
  }
});

app.get('/api/staff/forms/9465/fill-engine-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465FillEngineBoard(store), readiness: build9465FillEngineReadiness(store) });
});

app.post('/api/staff/forms/9465/fill-engine-status', requireStaff, (req, res) => {
  const record = record9465FillEngineStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_fill_engine_status_recorded', { status: record.status, zone_key: record.zone_key, client_output_allowed: false, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, qa_status: record, board: build9465FillEngineBoard(store), readiness: build9465FillEngineReadiness(store) });
});

app.get('/api/tax/forms/9465/capture-upload-fallback-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, plan: build9465CaptureUploadFallbackPlan(store), policy: FORM_9465_CAPTURE_UPLOAD_FALLBACK_POLICY });
});

app.get('/api/tax/forms/9465/coordinate-lock-checklist', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: build9465CoordinateLockChecklist(store) });
});

app.get('/api/tax/forms/9465/final-output-gate-report', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, report: build9465FinalOutputGateReport(store) });
});

app.post('/api/admin/forms/9465/upload-official-pdf', adminGuard, upload.single('pdf'), (req, res) => {
  try {
    const result = upload9465OfficialPdfFallback(store, req.file || {}, req.body || {}, { id: 'admin-token', role: 'admin' }, captureOfficialPdfBuffer);
    store.addEvent('form_9465_official_pdf_upload_fallback', { ok: Boolean(result.ok), status: result.status, sha256: result.validation ? result.validation.sha256 : '', official_form_id: result.official_form ? result.official_form.id : '' }, req);
    res.status(result.ok ? 200 : 400).json({ ...result, version: APP_VERSION });
  } catch (error) {
    store.addEvent('form_9465_official_pdf_upload_fallback_error', { message: error.message }, req);
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/coordinate-lock-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465CoordinateLockBoard(store), final_output_gate: build9465FinalOutputGateReport(store) });
});

app.post('/api/staff/forms/9465/coordinate-lock-status', requireStaff, (req, res) => {
  const record = record9465CoordinateLockStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_coordinate_lock_status_recorded', { status: record.status, page: record.page, zone_key: record.zone_key, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, coordinate_lock_status: record, board: build9465CoordinateLockBoard(store), final_output_gate: build9465FinalOutputGateReport(store) });
});

app.get('/api/staff/forms/9465/coordinate-lock-packet', requireStaff, async (req, res) => {
  try {
    const buffer = await create9465CoordinateLockPacketPdfBuffer(store);
    store.addEvent('form_9465_coordinate_lock_packet_generated', { byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-coordinate-lock-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/tax/forms/9465/official-sample-output-readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, readiness: build9465OfficialSampleOutputReadiness(store), policy: FORM_9465_OFFICIAL_SAMPLE_OUTPUT_POLICY });
});

app.get('/api/tax/forms/9465/visual-overlay-comparison-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, comparison_plan: build9465VisualOverlayComparisonPlan(store) });
});

app.post('/api/tax/forms/9465/official-sample-output-preview', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const preview = build9465OfficialSampleOutputPreview(answers, store);
  store.addEvent('form_9465_official_sample_preview_generated', { fill_plan_ok: Boolean(preview.fill_plan_ok), populated_page_1: preview.page_populated_counts.page_1, populated_page_2: preview.page_populated_counts.page_2, client_output_allowed: false }, req);
  res.status(preview.fill_plan_ok ? 200 : 400).json({ ok: Boolean(preview.fill_plan_ok), version: APP_VERSION, preview });
});

app.post('/api/tax/forms/9465/official-sample-output-packet', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const buffer = await create9465OfficialSampleOutputPacketPdfBuffer({ answers, store, sampleCaseKey: body.sample_case_key || 'ad_hoc' });
    const record = record9465OfficialSampleQaStatus(store, { status: 'comparison_packet_generated', sample_case_key: body.sample_case_key || 'ad_hoc', notes: 'Internal IRS Form 9465 official-sample visual comparison packet generated. Not client final output.' }, { id: 'system' });
    store.addEvent('form_9465_official_sample_output_packet_generated', { byte_length: buffer.length, qa_event_id: record.id, client_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-official-sample-comparison-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/official-sample-output-preview', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const preview = build9465OfficialSampleOutputPreview(answers, store);
  store.addEvent('case_9465_official_sample_preview_viewed', { case_id: c.id, fill_plan_ok: Boolean(preview.fill_plan_ok), client_output_allowed: false }, req);
  res.status(preview.fill_plan_ok ? 200 : 400).json({ ok: Boolean(preview.fill_plan_ok), version: APP_VERSION, case: publicCaseSummary(c), preview });
});

app.post('/api/cases/:id/forms/9465/official-sample-output-packet', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const body = req.body || {};
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(body.answers || {}) };
    const preview = build9465OfficialSampleOutputPreview(answers, store);
    if (!preview.output_gate.internal_comparison_packet_allowed) return res.status(400).json({ ok: false, error: '9465 official-sample comparison packet is blocked until validation errors are resolved.', preview });
    const buffer = await create9465OfficialSampleOutputPacketPdfBuffer({ answers, store, sampleCaseKey: c.id });
    const record = record9465OfficialSampleQaStatus(store, { status: 'comparison_packet_generated', sample_case_key: c.id, notes: 'Case-level internal IRS Form 9465 official-sample visual comparison packet generated. Not client final output.' }, req.user || {});
    store.addEvent('case_9465_official_sample_output_packet_generated', { case_id: c.id, byte_length: buffer.length, qa_event_id: record.id, client_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-official-sample-comparison-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/official-sample-qa-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465OfficialSampleQaBoard(store), readiness: build9465OfficialSampleOutputReadiness(store) });
});

app.post('/api/staff/forms/9465/official-sample-qa-status', requireStaff, (req, res) => {
  const record = record9465OfficialSampleQaStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_official_sample_qa_status_recorded', { status: record.status, page: record.page, zone_key: record.zone_key, client_output_allowed: false, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, official_sample_status: record, board: build9465OfficialSampleQaBoard(store), readiness: build9465OfficialSampleOutputReadiness(store) });
});


app.get('/api/tax/forms/9465/client-release-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: FORM_9465_CLIENT_RELEASE_POLICY });
});

app.post('/api/tax/forms/9465/client-verification-checklist', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const checklist = build9465ClientVerificationChecklist(answers, store, {});
  store.addEvent('form_9465_client_verification_checklist_generated', { status: checklist.status, missing: checklist.required_missing.length, client_output_allowed: false }, req);
  res.status(checklist.status === 'client_verification_incomplete' ? 400 : 200).json({ ok: checklist.status !== 'client_verification_incomplete', version: APP_VERSION, checklist });
});

app.post('/api/tax/forms/9465/print-signature-draft-readiness', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const readiness = build9465PrintSignatureDraftReadiness(store, {}, answers);
  store.addEvent('form_9465_print_signature_draft_readiness_generated', { print_signature_draft_allowed: readiness.print_signature_draft_allowed, final_client_irs_output_allowed: false, blockers: readiness.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, readiness });
});

app.post('/api/tax/forms/9465/print-signature-draft-packet', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const readiness = build9465PrintSignatureDraftReadiness(store, {}, answers);
    const buffer = await create9465PrintSignatureDraftPacketPdfBuffer({ answers, store, taxCase: {}, actor: { id: 'system' } });
    store.addEvent('form_9465_print_signature_draft_packet_generated', { byte_length: buffer.length, print_signature_draft_allowed: readiness.print_signature_draft_allowed, final_client_irs_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-print-signature-draft-release-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/client-verification', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const checklist = build9465ClientVerificationChecklist(answers, store, { caseId: c.id });
  store.addEvent('case_9465_client_verification_viewed', { case_id: c.id, status: checklist.status, missing: checklist.required_missing.length }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), checklist });
});

app.post('/api/cases/:id/forms/9465/client-verification', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const body = req.body || {};
  const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const answers = { ...currentAnswers, ...(body.answers || {}) };
  const result = create9465ClientVerificationRecord(store, c, answers, body, req.user || {});
  store.addEvent('case_9465_client_verification_recorded', { case_id: c.id, status: result.record.status, client_attested: result.record.client_attested, missing: result.record.unchecked_required_items.length }, req);
  res.status(result.record.status === 'client_values_need_correction' ? 409 : 200).json({ ok: result.record.status !== 'client_values_need_correction', version: APP_VERSION, verification: result.record, checklist: result.checklist, case: store.find('cases', (item) => item.id === c.id) || c });
});

app.get('/api/cases/:id/forms/9465/professional-release-gate', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const gate = build9465ProfessionalReleaseGate(store, c, answers);
  store.addEvent('case_9465_professional_release_gate_viewed', { case_id: c.id, print_signature_draft_allowed: gate.print_signature_draft_allowed, blockers: gate.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), gate });
});

app.get('/api/cases/:id/forms/9465/print-signature-draft-readiness', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const readiness = build9465PrintSignatureDraftReadiness(store, c, answers);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), readiness });
});

app.post('/api/cases/:id/forms/9465/print-signature-draft-packet', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const body = req.body || {};
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(body.answers || {}) };
    const readiness = build9465PrintSignatureDraftReadiness(store, c, answers);
    if (!readiness.print_signature_draft_allowed && body.override_print_signature_gate !== true && !isStaff(req.user)) {
      return res.status(409).json({ ok: false, version: APP_VERSION, error: 'Print/signature draft packet is blocked until client verification and professional release gates are satisfied.', readiness });
    }
    const buffer = await create9465PrintSignatureDraftPacketPdfBuffer({ answers, store, taxCase: c, actor: req.user || {} });
    store.addEvent('case_9465_print_signature_draft_packet_generated', { case_id: c.id, byte_length: buffer.length, print_signature_draft_allowed: readiness.print_signature_draft_allowed, final_client_irs_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-print-signature-draft-release-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/release-gate-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465ReleaseGateBoard(store) });
});

app.post('/api/staff/forms/9465/release-gate-status', requireStaff, (req, res) => {
  const payload = req.body || {};
  const c = payload.case_id ? store.find('cases', (item) => item.id === payload.case_id && !item.deleted_at) : {};
  const record = record9465ProfessionalReleaseStatus(store, c || {}, payload, req.staff || req.user || {});
  store.addEvent('form_9465_release_gate_status_recorded', { case_id: record.case_id, status: record.status, print_signature_draft_allowed: record.print_signature_draft_allowed, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, release_status: record, board: build9465ReleaseGateBoard(store) });
});

app.post('/api/staff/cases/:id/forms/9465/professional-release', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const record = record9465ProfessionalReleaseStatus(store, c, { ...(req.body || {}), status: (req.body || {}).status || 'professional_released_for_print_signature_draft' }, req.staff || req.user || {});
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const gate = build9465ProfessionalReleaseGate(store, store.find('cases', (item) => item.id === c.id) || c, answers);
  store.addEvent('case_9465_professional_release_recorded', { case_id: c.id, status: record.status, print_signature_draft_allowed: record.print_signature_draft_allowed }, req);
  res.json({ ok: true, version: APP_VERSION, release_status: record, gate, case: store.find('cases', (item) => item.id === c.id) || c });
});




app.get('/api/tax/forms/9465/operational-qa-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: FORM_9465_OPERATIONAL_QA_POLICY });
});

app.get('/api/tax/forms/9465/operational-capture-test', (req, res) => {
  const test = build9465OperationalCaptureTest(store);
  store.addEvent('form_9465_operational_capture_test_viewed', { status: test.status, passed: test.passed, required_checks: test.required_checks }, req);
  res.json({ ok: true, version: APP_VERSION, test });
});

app.get('/api/tax/forms/9465/true-coordinate-qa-workflow', (req, res) => {
  const workflow = build9465TrueCoordinateQaWorkflow(store);
  store.addEvent('form_9465_true_coordinate_qa_workflow_viewed', { status: workflow.status, passed: workflow.passed, required_checks: workflow.required_checks }, req);
  res.json({ ok: true, version: APP_VERSION, workflow });
});

app.get('/api/tax/forms/9465/final-release-readiness-from-operational-qa', (req, res) => {
  const readiness = build9465FinalReleaseReadinessFromOperationalQa(store, {}, {});
  store.addEvent('form_9465_final_release_readiness_from_operational_qa_viewed', { status: readiness.status, client_output_allowed: readiness.client_output_allowed, blocker_count: readiness.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, readiness });
});

app.post('/api/tax/forms/9465/operational-qa-packet', async (req, res) => {
  try {
    const answers = (req.body || {}).answers || req.body || {};
    const buffer = await create9465OperationalQaPacketPdfBuffer({ store, answers, taxCase: {}, actor: { id: 'system' } });
    store.addEvent('form_9465_operational_qa_packet_generated', { byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-operational-qa-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/final-release-readiness-from-operational-qa', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const readiness = build9465FinalReleaseReadinessFromOperationalQa(store, c, answers);
  store.addEvent('case_9465_final_release_readiness_from_operational_qa_viewed', { case_id: c.id, status: readiness.status, client_output_allowed: readiness.client_output_allowed, blocker_count: readiness.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), readiness });
});

app.post('/api/cases/:id/forms/9465/operational-qa-packet', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...((req.body || {}).answers || {}) };
    const buffer = await create9465OperationalQaPacketPdfBuffer({ store, answers, taxCase: c, actor: req.user || {} });
    store.addEvent('case_9465_operational_qa_packet_generated', { case_id: c.id, byte_length: buffer.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-operational-qa-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/operational-qa-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465OperationalQaBoard(store) });
});

app.post('/api/staff/forms/9465/true-coordinate-qa-status', requireStaff, (req, res) => {
  const record = record9465TrueCoordinateQaStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_true_coordinate_qa_status_recorded', { status: record.status, page: record.page, comparison_summary: record.comparison_summary, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, qa_status: record, board: build9465OperationalQaBoard(store) });
});


app.get('/api/tax/forms/9465/capture-completion-readiness', (req, res) => {
  const readiness = build9465CaptureCompletionReadiness(store);
  store.addEvent('form_9465_capture_completion_readiness_viewed', { status: readiness.status, actual_gate_passed: readiness.actual_gate_passed, client_final_output_allowed: readiness.client_final_output_allowed }, req);
  res.json({ ok: true, version: APP_VERSION, readiness, policy: FORM_9465_CAPTURE_COMPLETION_POLICY });
});

app.get('/api/tax/forms/9465/coordinate-lock-simulation-plan', (req, res) => {
  const plan = build9465CoordinateLockSimulationPlan(store);
  store.addEvent('form_9465_coordinate_lock_simulation_plan_viewed', { status: plan.status, staff_simulation_approved: plan.simulation_summary.staff_simulation_approved }, req);
  res.json({ ok: true, version: APP_VERSION, simulation_plan: plan });
});

app.post('/api/tax/forms/9465/staff-approval-gate-report', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const report = build9465StaffApprovalGateReport(store, {}, answers);
  store.addEvent('form_9465_staff_approval_gate_report_generated', { passed: report.passed, required_checks: report.required_checks, client_output_allowed: report.client_output_allowed }, req);
  res.json({ ok: true, version: APP_VERSION, report });
});

app.post('/api/tax/forms/9465/capture-completion-packet', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const buffer = await create9465CaptureCompletionPacketPdfBuffer({ store, answers, taxCase: {}, actor: { id: 'system' } });
    store.addEvent('form_9465_capture_completion_packet_generated', { byte_length: buffer.length, client_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-capture-completion-coordinate-simulation-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/capture-completion-readiness', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const readiness = build9465CaptureCompletionReadiness(store);
  store.addEvent('case_9465_capture_completion_readiness_viewed', { case_id: c.id, status: readiness.status, actual_gate_passed: readiness.actual_gate_passed }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), readiness });
});

app.post('/api/cases/:id/forms/9465/staff-approval-gate-report', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const answers = { ...currentAnswers, ...(((req.body || {}).answers) || {}) };
  const report = build9465StaffApprovalGateReport(store, c, answers);
  store.addEvent('case_9465_staff_approval_gate_report_generated', { case_id: c.id, passed: report.passed, required_checks: report.required_checks, client_output_allowed: report.client_output_allowed }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), report });
});

app.post('/api/cases/:id/forms/9465/capture-completion-packet', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(((req.body || {}).answers) || {}) };
    const buffer = await create9465CaptureCompletionPacketPdfBuffer({ store, taxCase: c, answers, actor: req.user || {} });
    store.addEvent('case_9465_capture_completion_packet_generated', { case_id: c.id, byte_length: buffer.length, client_output_allowed: false }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-capture-completion-coordinate-simulation-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/capture-completion-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465CaptureCompletionBoard(store) });
});

app.post('/api/staff/forms/9465/capture-completion-status', requireStaff, (req, res) => {
  const record = record9465CaptureCompletionStatus(store, req.body || {}, req.staff || req.user || {});
  store.addEvent('form_9465_capture_completion_status_recorded', { status: record.status, simulation_only: record.simulation_only, page: record.page, staff_id: req.staff ? req.staff.id : (req.user ? req.user.id : '') }, req);
  res.json({ ok: true, version: APP_VERSION, status_record: record, board: build9465CaptureCompletionBoard(store) });
});

app.post('/api/staff/forms/9465/staff-approval-gate-status', requireStaff, (req, res) => {
  const body = req.body || {};
  const status = body.status || (body.simulation_only ? 'simulation_staff_approved' : 'actual_coordinate_lock_staff_approved');
  const record = record9465CaptureCompletionStatus(store, { ...body, status }, req.staff || req.user || {});
  const report = build9465StaffApprovalGateReport(store, {}, {});
  store.addEvent('form_9465_staff_approval_gate_status_recorded', { status: record.status, simulation_only: record.simulation_only, client_output_allowed: false }, req);
  res.json({ ok: true, version: APP_VERSION, status_record: record, report, board: build9465CaptureCompletionBoard(store) });
});

app.get('/api/tax/forms/9465/final-release-policy', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, policy: FORM_9465_FINAL_RELEASE_POLICY });
});

app.post('/api/tax/forms/9465/final-output-gate-audit', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const audit = build9465FinalOutputGateAudit(store, {}, answers);
  store.addEvent('form_9465_final_output_gate_audit_generated', { passed: audit.passed, required_gates: audit.required_gates, final_client_irs_output_allowed: audit.final_client_irs_output_allowed, blocker_count: audit.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, audit });
});

app.post('/api/tax/forms/9465/client-ready-draft-path', (req, res) => {
  const body = req.body || {};
  const answers = body.answers || body;
  const pathReport = build9465ClientReadyDraftPath(store, {}, answers);
  store.addEvent('form_9465_client_ready_draft_path_generated', { status: pathReport.status, final_client_irs_output_allowed: pathReport.audit_summary.final_client_irs_output_allowed, blocker_count: pathReport.audit_summary.blocker_count }, req);
  res.json({ ok: true, version: APP_VERSION, draft_path: pathReport });
});

app.post('/api/tax/forms/9465/client-ready-draft-packet', async (req, res) => {
  try {
    const body = req.body || {};
    const answers = body.answers || body;
    const audit = build9465FinalOutputGateAudit(store, {}, answers);
    const buffer = await create9465ClientReadyDraftPacketPdfBuffer({ answers, store, taxCase: {}, actor: { id: 'system' }, mode: 'ad_hoc_audit_packet' });
    store.addEvent('form_9465_client_ready_draft_packet_generated', { byte_length: buffer.length, final_client_irs_output_allowed: audit.final_client_irs_output_allowed, blocker_count: audit.blockers.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="justice-tax-solutions-irs-9465-final-output-gate-audit-packet.pdf"');
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/cases/:id/forms/9465/final-output-gate-audit', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const audit = build9465FinalOutputGateAudit(store, c, answers);
  store.addEvent('case_9465_final_output_gate_audit_viewed', { case_id: c.id, passed: audit.passed, required_gates: audit.required_gates, final_client_irs_output_allowed: audit.final_client_irs_output_allowed, blocker_count: audit.blockers.length }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), audit });
});

app.get('/api/cases/:id/forms/9465/client-ready-draft-path', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const answers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
  const pathReport = build9465ClientReadyDraftPath(store, c, answers);
  store.addEvent('case_9465_client_ready_draft_path_viewed', { case_id: c.id, status: pathReport.status, final_client_irs_output_allowed: pathReport.audit_summary.final_client_irs_output_allowed, blocker_count: pathReport.audit_summary.blocker_count }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), draft_path: pathReport });
});

app.post('/api/cases/:id/forms/9465/client-ready-draft-packet', requireUser, async (req, res) => {
  try {
    const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
    if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
    const body = req.body || {};
    const currentAnswers = c.form_answers && c.form_answers['9465'] ? c.form_answers['9465'] : (c.form_answers || c.intake_answers || {});
    const answers = { ...currentAnswers, ...(body.answers || {}) };
    const audit = build9465FinalOutputGateAudit(store, c, answers);
    if (!audit.final_client_irs_output_allowed && body.override_final_output_gate !== true && !isStaff(req.user)) {
      return res.status(409).json({ ok: false, version: APP_VERSION, error: 'Client-ready IRS Form 9465 draft is blocked until final output gates pass. Staff may generate audit packets only.', audit });
    }
    const buffer = await create9465ClientReadyDraftPacketPdfBuffer({ answers, store, taxCase: c, actor: req.user || {}, mode: audit.final_client_irs_output_allowed ? 'client_ready_draft_release' : 'staff_audit_packet' });
    store.addEvent('case_9465_client_ready_draft_packet_generated', { case_id: c.id, byte_length: buffer.length, final_client_irs_output_allowed: audit.final_client_irs_output_allowed, blocker_count: audit.blockers.length }, req);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="case-${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}-irs-9465-final-output-gate-audit-packet.pdf"`);
    res.send(buffer);
  } catch (error) {
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.get('/api/staff/forms/9465/final-release-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: build9465FinalReleaseBoard(store) });
});

app.post('/api/staff/forms/9465/final-release-audit-status', requireStaff, (req, res) => {
  const payload = req.body || {};
  const c = payload.case_id ? store.find('cases', (item) => item.id === payload.case_id && !item.deleted_at) : {};
  const result = record9465FinalReleaseAuditStatus(store, c || {}, payload, req.staff || req.user || {});
  store.addEvent('form_9465_final_release_audit_status_recorded', { case_id: result.record.case_id, status: result.record.status, final_client_irs_output_allowed: result.record.final_client_irs_output_allowed, blocker_count: (result.record.blockers || []).length }, req);
  res.json({ ok: true, version: APP_VERSION, final_release_status: result.record, audit: result.audit, board: build9465FinalReleaseBoard(store) });
});

app.post('/api/cases/:id/client-checklist/:itemId/status', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const status = ['open','working','uploaded','answered','not_applicable','complete'].includes(String((req.body || {}).status || '')) ? String(req.body.status) : 'complete';
  const event = store.insert('client_checklist_events', { id: `chk_${uuidv4()}`, case_id: c.id, item_id: safeDisplay(req.params.itemId, 120), status, note: safeDisplay((req.body || {}).note || '', 800), actor_user_id: req.user.id, actor_role: req.user.role || 'client' });
  store.addEvent('client_checklist_status_updated', { case_id: c.id, item_id: event.item_id, status, actor_role: event.actor_role }, req);
  res.json({ ok: true, event });
});

app.post('/api/cases/:id/messages', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const body = safeDisplay((req.body || {}).body || '', 2000);
  if (!body) return res.status(400).json({ ok: false, error: 'Message body is required.' });
  const message = store.insert('messages', { id: `msg_${uuidv4()}`, case_id: c.id, user_id: req.user.id, author_email: req.user.email, author_role: req.user.role || 'client', body, visibility: isStaff(req.user) ? safeDisplay((req.body || {}).visibility || 'staff_and_client', 60) : 'staff_and_client', status: 'open' });
  store.addEvent('case_message_created', { case_id: c.id, message_id: message.id, author_role: message.author_role }, req);
  res.json({ ok: true, message });
});

app.get('/api/cases/:id/field-fill-plan', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const plan = buildFieldFillPlan(c, c.documents || []);
  const binder = workpaperBinderForCase(c, c.documents || []);
  const updated = store.update('cases', c.id, { field_fill_plan: plan, document_binder: binder, document_readiness_score: plan.readiness_score });
  store.addEvent('field_fill_plan_generated', { case_id: c.id, readiness_score: plan.readiness_score, targets: plan.field_targets.length }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), field_fill_plan: plan, document_binder: binder });
});

app.post('/api/cases/:id/done-uploading', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const plan = buildFieldFillPlan(c, c.documents || []);
  const updated = store.update('cases', c.id, { client_done_uploading: true, client_done_uploading_at: new Date().toISOString(), field_fill_plan: plan, document_readiness_score: plan.readiness_score, status: c.status === 'started' ? 'client_done_uploading_ready_for_triage' : c.status });
  store.addEvent('client_done_uploading', { case_id: c.id, readiness_score: plan.readiness_score, missing_document_types: plan.missing_document_types }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), field_fill_plan: plan, message: plan.missing_document_types.length ? 'We recorded that you are done uploading for now. The checklist still shows possible missing items for staff/professional review.' : 'We recorded that you are done uploading. Staff can begin review.' });
});

app.post('/api/cases/:id/field/:targetIndex/verify', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const plan = c.field_fill_plan || buildFieldFillPlan(c, c.documents || []);
  const idx = Number(req.params.targetIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= plan.field_targets.length) return res.status(400).json({ ok: false, error: 'Unknown field target.' });
  const status = ['needs_verification','client_confirmed','verified','rejected','professional_override'].includes(String((req.body || {}).status || '')) ? String(req.body.status) : 'client_confirmed';
  plan.field_targets[idx] = { ...plan.field_targets[idx], status, value_summary: safeDisplay((req.body || {}).value_summary || '', 300), verified_by: req.user.id, verified_role: req.user.role || 'client', verified_at: new Date().toISOString(), note: safeDisplay((req.body || {}).note || '', 1000) };
  const updated = store.update('cases', c.id, { field_fill_plan: plan });
  store.addEvent('field_target_status_updated', { case_id: c.id, target_index: idx, status }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), field_fill_plan: plan });
});

app.post('/api/cases/:id/submit-review', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const clientReadiness = buildCaseClientReadiness(c);
  if (!clientReadiness.ready_for_paid_review_request) return res.status(409).json({ ok: false, error: 'Please resolve required acknowledgments/contact blockers before submitting for review.', client_readiness: clientReadiness });
  const reviewPlan = buildReviewPlan(c);
  const reviewRequest = store.insert('review_requests', {
    id: `rev_${uuidv4()}`,
    case_id: c.id,
    user_id: req.user.id,
    requested_by_email: req.user.email,
    status: reviewPlan.reviewStatusSuggestion,
    recommended_product: reviewPlan.recommendedProduct,
    tier_key: reviewPlan.tier.key,
    tier_label: reviewPlan.tier.label,
    readiness_score: reviewPlan.readinessScore,
    client_consent: Boolean((req.body || {}).client_consent),
    consent_text: safeDisplay((req.body || {}).consent_text || reviewPlan.clientConsentSummary, 1200)
  });
  const updated = store.update('cases', c.id, { status: 'submitted_for_human_tax_review', submitted_at: new Date().toISOString(), review_plan: reviewPlan, review_request_id: reviewRequest.id, review_recommended_product: reviewPlan.recommendedProduct, review_readiness_score: reviewPlan.readinessScore });
  store.addEvent('case_submitted_for_review', { case_id: c.id, risk_level: c.risk_level, review_request_id: reviewRequest.id, tier: reviewPlan.tier.key }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), review_request: reviewRequest, review_plan: reviewPlan });
});

app.get('/api/cases/:id/review-plan', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const reviewPlan = buildReviewPlan(c);
  res.json({ ok: true, case: publicCaseSummary({ ...c, review_plan: reviewPlan }), review_plan: reviewPlan, review_requests: store.list('review_requests', (r) => r.case_id === c.id && !r.deleted_at) });
});

app.post('/api/cases/:id/request-paid-review', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const clientReadiness = buildCaseClientReadiness(c);
  if (!clientReadiness.ready_for_paid_review_request) return res.status(409).json({ ok: false, error: 'Please resolve required acknowledgments/contact blockers before requesting paid review.', client_readiness: clientReadiness });
  const reviewPlan = buildReviewPlan(c);
  const product = commercialTerms.normalizeServiceKey(safeDisplay((req.body || {}).product_type || reviewPlan.recommendedProduct || c.selected_tier || 'notice_action_plan', 80));
  const tier = pricingTierForProduct(product);
  if (!tier) return res.status(400).json({ ok: false, error: 'Unknown product tier.' });
  const payment = store.insert('payments', { id: `payreq_${uuidv4()}`, case_id: c.id, email: c.email || req.user.email, product_type: product, amount_total_cents: tier.publicPriceCents, status: 'requested_not_paid', referral_code: c.referral_code || '', checkout_note: 'Stripe checkout/webhook support exists but is not configured. Staff can record a test payment only for development.' });
  const updated = store.update('cases', c.id, { selected_tier: product, payment_status: 'requested_not_paid', payment_request_id: payment.id, status: 'payment_requested_for_review', review_plan: reviewPlan });
  store.addEvent('case_paid_review_requested', { case_id: c.id, product_type: product, amount_total_cents: tier.publicPriceCents }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), payment_request: payment, review_plan: reviewPlan });
});


app.get('/api/cases/:id/payment-summary', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), payment_summary: buildCasePaymentSummary(store, c.id) });
});

app.get('/api/cases/:id/quotes', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), quotes: store.list('quotes', (q) => q.case_id === c.id && !q.deleted_at), payment_summary: buildCasePaymentSummary(store, c.id) });
});

app.post('/api/cases/:id/quote-request', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const product = commercialTerms.normalizeServiceKey(safeDisplay((req.body || {}).product_type || c.selected_tier || c.review_recommended_product || 'notice_action_plan', 80));
  const tier = pricingTierForProduct(product);
  const quote = createQuoteRecord(store, { caseData: c, user: req.user, body: { ...(req.body || {}), product_type: product, status: 'draft', requires_custom_quote: true, quote_note: safeDisplay((req.body || {}).quote_note || 'Customer requested a quote/upgrade before paid work begins.', 1200) }, tier, createdBy: req.user });
  const updated = store.update('cases', c.id, { quote_status: 'requested', quote_request_id: quote.id, status: c.status === 'started' ? 'quote_requested' : c.status }) || c;
  store.addEvent('customer_quote_requested', { case_id: c.id, quote_id: quote.id, product_type: product }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(updated), quote, workflow: buildPaymentQuoteEmailWorkflow({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET) }) });
});

app.post('/api/cases/:id/quotes/:quoteId/customer-approval', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const quote = store.find('quotes', (q) => q.id === req.params.quoteId && q.case_id === c.id && !q.deleted_at);
  if (!quote) return res.status(404).json({ ok: false, error: 'Quote not found.' });
  const approved = approveQuote(store, quote.id, req.user, req.body || {});
  if (!approved) return res.status(404).json({ ok: false, error: 'Quote not found or not authorized.' });
  const updated = store.update('cases', c.id, { quote_status: approved.status, selected_tier: approved.product_type || c.selected_tier || '', quoted_amount_cents: approved.amount_total_cents, status: approved.status === 'customer_approved' ? 'quote_approved_payment_needed' : 'quote_declined' }) || c;
  createSafeMessageEvent(store, { caseData: updated, user: req.user, templateKey: approved.status === 'customer_approved' ? 'quote_approved' : 'quote_ready', payload: { quote_id: approved.id }, actor: req.user, status: 'queued_manual_send' });
  store.addEvent('customer_quote_status_recorded', { case_id: c.id, quote_id: approved.id, status: approved.status }, req);
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(updated), quote: approved, payment_summary: buildCasePaymentSummary(store, c.id) });
});

app.get('/api/cases/:id/appointment-messages', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(c), messages: store.list('transactional_messages', (m) => m.case_id === c.id && !m.deleted_at), note: 'Email/message records are safe summaries only. Sign in is required for sensitive details.' });
});


app.get('/api/cases/:id/pre-session-readiness', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, version: APP_VERSION, readiness: buildPreSessionReadiness(c), routing: buildSessionRouting({ caseData: c }) });
});

app.post('/api/cases/:id/professional-session-request', requireUser, async (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const created = createSessionRequest(store, c, req.user, req.body || {});
  store.addEvent('professional_session_requested', { case_id: c.id, request_id: created.request.id, final_level: created.routing.finalLevel, customer_requested_professional: created.routing.customerRequestedProfessional }, req);
  await sendCaseTransactionalEmail(c, 'consultation_request', `/dashboard.html?case=${encodeURIComponent(c.id)}`, req, { request_id: created.request.id, final_level: created.routing.finalLevel });
  res.json({ ok: true, version: APP_VERSION, ...created });
});

app.get('/api/cases/:id/appointment-options', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const sessionRequest = store.find('professional_session_requests', (r) => r.case_id === c.id && !r.deleted_at) || {};
  res.json({ ok: true, version: APP_VERSION, options: buildAppointmentOptions({ caseData: c, sessionRequest }), readiness: buildSchedulingReadiness({ caseData: c, sessionRequest }) });
});

app.post('/api/cases/:id/appointment-scheduling-request', requireUser, async (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const appointment = createAppointmentSchedulingRequest(store, c, req.user, req.body || {});
  store.addEvent('appointment_scheduling_requested', { case_id: c.id, appointment_id: appointment.id, meeting_provider: appointment.meeting_provider, appointment_status: appointment.appointment_status }, req);
  await sendCaseTransactionalEmail(c, 'consultation_request', `/dashboard.html?case=${encodeURIComponent(c.id)}`, req, { appointment_id: appointment.id, appointment_status: appointment.appointment_status });
  res.json({ ok: true, version: APP_VERSION, appointment, options: buildAppointmentOptions({ caseData: c }), readiness: buildSchedulingReadiness({ caseData: c, sessionRequest: appointment }) });
});

app.post('/api/payments/create-checkout-session', requireUser, async (req, res) => {
  return res.status(409).json({ ok: false, error: 'Public-user platform access is free. Taxpayer case checkout is disabled under the current pricing model. Separately retained professional fees are handled outside this platform checkout.', pricing_model: professionalMembershipPricing.publicPricingModel(process.env) });
  const body = req.body || {};
  const quoteId = safeDisplay(body.quote_id || '', 120);
  const quote = quoteId ? store.find('quotes', (q) => q.id === quoteId && !q.deleted_at) : null;
  const caseId = safeDisplay(body.case_id || (quote && quote.case_id) || '', 120);
  const c = caseId ? store.find('cases', (item) => item.id === caseId && !item.deleted_at) : null;
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  if (quote && !['customer_approved','converted_to_payment_request'].includes(quote.status)) return res.status(409).json({ ok: false, error: 'Customer quote approval is required before checkout.', quote });
  const product = commercialTerms.normalizeServiceKey(safeDisplay(body.product_type || (quote && quote.product_type) || c.review_recommended_product || c.selected_tier || 'notice_action_plan', 80));
  const gate = commercialTerms.checkoutAllowed(store, { caseId: c.id, serviceKey: product, userId: req.user.id });
  if (!gate.allowed) return res.status(409).json({ ok: false, error: 'Checkout is not available until the approved price and current engagement terms are accepted.', blockers: gate.blockers });
  const tier = pricingTierForProduct(product);
  const amountCents = Number((quote && quote.amount_total_cents) || (tier && tier.publicPriceCents) || 0);
  const productLabel = safeDisplay((quote && quote.product_label) || (tier && tier.label) || product, 160);
  if ((!tier && !quote) || amountCents <= 0) return res.status(400).json({ ok: false, error: 'Unknown, free, or invalid product/quote amount.' });
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ ok: false, configured: false, error: 'Secure online payment is not yet configured. No charge was created.' });
  const idempotencyKey = crypto.createHash('sha256').update(`${req.user.id}:${c.id}:${quote ? quote.id : ''}:${product}:${amountCents}`).digest('hex');
  const priorPayment = store.find('payments', (row) => row.idempotency_key === idempotencyKey && !row.deleted_at && !['failed','checkout_expired','refunded'].includes(row.status));
  if (priorPayment && priorPayment.checkout_url) return res.json({ ok: true, configured: true, duplicate_safe: true, payment: priorPayment, checkout_url: priorPayment.checkout_url });
  const payment = store.insert('payments', { id: `pay_${uuidv4()}`, idempotency_key: idempotencyKey, quote_id: quote ? quote.id : '', engagement_acceptance_id: gate.engagement_acceptance ? gate.engagement_acceptance.id : '', case_id: c.id, email: c.email || req.user.email, product_type: product, amount_total_cents: amountCents, status: 'checkout_creating', referral_code: c.referral_code || req.user.referred_by_code || '', created_by_user_id: req.user.id });
  try {
    const session = await stripe.checkout.sessions.create({ mode: 'payment', success_url: `${PAYMENT_SUCCESS_URL}${PAYMENT_SUCCESS_URL.includes('?') ? '&' : '?'}case=${encodeURIComponent(payment.case_id)}&payment_id=${encodeURIComponent(payment.id)}`, cancel_url: PAYMENT_CANCEL_URL, customer_email: payment.email || req.user.email, line_items: [{ price_data: { currency: 'usd', product_data: { name: productLabel }, unit_amount: amountCents }, quantity: 1 }], metadata: { payment_id: payment.id, quote_id: payment.quote_id || '', engagement_acceptance_id: payment.engagement_acceptance_id || '', case_id: payment.case_id, product_type: product, referral_code: payment.referral_code || '', email: payment.email || '' } }, { idempotencyKey });
    const updated = store.update('payments', payment.id, { stripe_checkout_session_id: session.id, checkout_url: session.url, status: 'checkout_created' });
    store.update('cases', c.id, { payment_status: 'checkout_created', payment_request_id: payment.id, selected_tier: product });
    store.insert('payment_events', { payment_id: payment.id, case_id: c.id, event_type: 'checkout_created', status: 'checkout_created', amount_cents: amountCents });
    store.addEvent('stripe_checkout_created', { payment_id: payment.id, case_id: c.id, product_type: product }, req);
    return res.json({ ok: true, configured: true, payment: updated, checkout_url: session.url });
  } catch (error) {
    store.update('payments', payment.id, { status: 'checkout_creation_failed', error_summary: String(error.message || error).slice(0,300) });
    return res.status(502).json({ ok: false, error: 'Secure checkout could not be created. No successful payment was recorded.' });
  }
});

app.get('/api/cases/:id/reviewer-disclosure', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const pro = c.assigned_professional_id ? store.find('professionals', (p) => p.id === c.assigned_professional_id && !p.deleted_at) : null;
  const signoffs = store.list('professional_signoffs', (s) => s.case_id === c.id && !s.deleted_at && (s.final_release_allowed || c.release_status === 'released_to_client'));
  res.json({ ok: true, version: APP_VERSION, disclosure: buildClientReviewerDisclosure(c, pro, signoffs) });
});

app.get('/api/cases/:id/release-summary', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const releases = store.list('release_events', (r) => r.case_id === c.id && !r.deleted_at);
  const notes = store.list('review_notes', (n) => n.case_id === c.id && !n.deleted_at && n.visible_to_client !== false);
  store.logAccess('release_summary_viewed', { case_id: c.id, actor_user_id: req.user.id, release_count: releases.length }, req);
  res.json({ ok: true, case: publicCaseSummary(c), releases, notes, message: releases.length ? 'Released review notes are shown below. Confirm all facts with the assigned professional before filing, signing, or responding to an agency.' : 'No final review output has been released yet.' });
});

app.get('/api/cases/:caseId/documents/:documentId/download', requireUser, async (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const doc = store.getDocument(req.params.documentId);
  if (!doc || doc.case_id !== c.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  try {
    const buffer = doc.source_type === 'user_upload'
      ? await privateObjectStorage.getPlaintextObject(doc, { allowQuarantine: false })
      : store.readUploadedFile(doc);
    if (!buffer) return res.status(404).json({ ok: false, error: 'Document not found.' });
    store.logAccess('document_download_decrypted', { case_id: c.id, document_id: doc.id, actor_user_id: req.user.id, actor_role: req.user.role || 'client', malware_scan_status: doc.malware_scan_status || '' }, req);
    res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${String(doc.original_name || doc.stored_name || 'document').replace(/"/g, '')}"`);
    res.send(buffer);
  } catch (error) {
    return res.status(423).json({ ok: false, error: 'Document access remains locked until required safety checks pass.', detail: error.message });
  }
});


app.get('/api/cases/:caseId/documents/:documentId/extraction', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const doc = store.getDocument(req.params.documentId);
  if (!doc || doc.case_id !== c.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  store.logAccess('document_extraction_profile_viewed', { case_id: c.id, document_id: doc.id, actor_user_id: req.user.id, actor_role: req.user.role || 'client' }, req);
  res.json({
    ok: true,
    case: publicCaseSummary(c),
    document: {
      id: doc.id,
      original_name: doc.original_name,
      mime_type: doc.mime_type,
      size_bytes: doc.size_bytes,
      classification: doc.classification || null,
      extraction_profile: doc.extraction_profile || null,
      extracted_fields: doc.extracted_fields || [],
      extracted_text_preview: doc.extracted_text_preview || ''
    },
    verification_history: store.list('document_verifications', (v) => v.case_id === c.id && v.document_id === doc.id && !v.deleted_at)
  });
});

app.post('/api/cases/:caseId/documents/:documentId/fields/:fieldKey/verify', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const doc = store.getDocument(req.params.documentId);
  if (!doc || doc.case_id !== c.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  const body = req.body || {};
  const profile = doc.extraction_profile || {};
  const fields = Array.isArray(profile.extracted_fields) ? profile.extracted_fields : (doc.extracted_fields || []);
  const fieldKey = safeDisplay(req.params.fieldKey, 120);
  const idx = fields.findIndex((f) => f.key === fieldKey);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'Extracted field not found.' });
  const allowed = ['client_confirmed','verified','rejected','manual_corrected','professional_override'];
  const status = allowed.includes(String(body.status || '')) ? String(body.status) : (isStaff(req.user) ? 'verified' : 'client_confirmed');
  const correctedValue = safeDisplay(body.corrected_value || body.value || fields[idx].value || '', 300);
  fields[idx] = {
    ...fields[idx],
    status,
    corrected_value: correctedValue,
    verified_by: req.user.id,
    verified_role: req.user.role || 'client',
    verified_at: new Date().toISOString(),
    note: safeDisplay(body.note || '', 800)
  };
  const nextProfile = { ...profile, extracted_fields: fields, human_verification_required: fields.some((f) => !['verified','rejected','professional_override'].includes(String(f.status || ''))) };
  const updatedDoc = store.update('documents', doc.id, { extraction_profile: nextProfile, extracted_fields: fields });
  const nextDocs = (c.documents || []).map((d) => d.id === doc.id ? { ...d, extraction_profile: nextProfile, extracted_fields: fields } : d);
  const nextCase = { ...c, documents: nextDocs };
  const plan = buildFieldFillPlan(nextCase, nextDocs);
  const binder = workpaperBinderForCase(nextCase, nextDocs);
  const updatedCase = store.update('cases', c.id, { documents: nextDocs, field_fill_plan: plan, document_binder: binder, document_readiness_score: plan.readiness_score, extraction_summary: summarizeCaseExtraction(nextDocs) });
  const verification = store.insert('document_verifications', { id: `docver_${uuidv4()}`, case_id: c.id, document_id: doc.id, field_key: fieldKey, status, corrected_value: correctedValue, actor_user_id: req.user.id, actor_role: req.user.role || 'client', note: safeDisplay(body.note || '', 800) });
  store.addEvent('document_extracted_field_verified', { case_id: c.id, document_id: doc.id, field_key: fieldKey, status, actor_role: req.user.role || 'client' }, req);
  res.json({ ok: true, case: publicCaseSummary(updatedCase), document: updatedDoc, verification, field_fill_plan: plan });
});

app.post('/api/staff/cases/:caseId/documents/:documentId/classify', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const doc = store.getDocument(req.params.documentId);
  if (!doc || doc.case_id !== c.id) return res.status(404).json({ ok: false, error: 'Document not found.' });
  const typeKey = safeDisplay((req.body || {}).document_type_key || '', 80);
  const type = TAX_DOCUMENT_TYPES.find((entry) => entry.key === typeKey);
  if (!type) return res.status(400).json({ ok: false, error: 'Unknown document type.' });
  const actor = req.user || req.staff || { id: 'staff', role: 'staff' };
  const classification = { ...type, confidence: 'human-confirmed', confidence_score: 100, classifier: `staff:${actor.id}` };
  const profile = doc.extraction_profile || {};
  const updatedDoc = store.update('documents', doc.id, { classification, document_workflow: classification.workflow, classifier: classification.classifier, extraction_profile: { ...profile, staff_classification_confirmed: true } });
  const nextDocs = (c.documents || []).map((d) => d.id === doc.id ? { ...d, classification, extraction_profile: updatedDoc.extraction_profile } : d);
  const nextCase = { ...c, documents: nextDocs };
  const plan = buildFieldFillPlan(nextCase, nextDocs);
  const binder = workpaperBinderForCase(nextCase, nextDocs);
  const updatedCase = store.update('cases', c.id, { documents: nextDocs, field_fill_plan: plan, document_binder: binder, document_readiness_score: plan.readiness_score, extraction_summary: summarizeCaseExtraction(nextDocs) });
  store.addEvent('staff_document_classification_confirmed', { case_id: c.id, document_id: doc.id, document_type_key: typeKey, actor_role: actor.role || 'staff' }, req);
  res.json({ ok: true, case: publicCaseSummary(updatedCase), document: updatedDoc, field_fill_plan: plan });
});

app.get('/api/staff/document-verification-queue', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at);
  res.json({ ok: true, queue: buildVerificationQueue(cases), extraction_jobs: store.list('extraction_jobs', (j) => !j.deleted_at).slice(0, 200) });
});

app.get('/api/tax/extraction-controls', (req, res) => res.json({
  ok: true,
  version: APP_VERSION,
  controls: [
    'Local extraction is a starter layer for text PDFs and text-like uploads only.',
    'Image-only PDFs and photos require configured OCR/document-AI provider or manual entry.',
    'Every source-to-field value has confidence and must be verified before filing or agency response.',
    'Tax-year, deadline, SSN/TIN, bank-account, balance/refund, and signature fields are high-risk verification fields.',
    'Professional override creates an audit event and should be used only by authorized preparers/reviewers.'
  ],
  production_ocr_provider_configured: process.env.OCR_PROVIDER_CONFIGURED === 'true' || process.env.TEXTRACT_CONFIGURED === 'true' || process.env.GOOGLE_DOCUMENT_AI_CONFIGURED === 'true'
}));

app.post('/api/referrals', (req, res) => {
  try {
    const body = req.body || {};
    if (!body.partner_name || !body.email) return res.status(400).json({ ok: false, error: 'Partner name and email are required.' });
    const requested = normalizeReferralCode(body.requested_code || '');
    const existingByEmail = store.find('referrals', (item) => !item.deleted_at && String(item.email || '').toLowerCase() === String(body.email || '').toLowerCase());
    if (existingByEmail) return res.json({ ok: true, referral: decorateReferral(existingByEmail, req) });
    const code = requested || generateUniqueReferralCode(body.email, 'client');
    const existingByCode = findReferrerByCode(code);
    if (existingByCode) return res.status(409).json({ ok: false, error: 'That requested code already exists. Try another.' });
    const referral = store.insert('referrals', { id: `ref_${uuidv4()}`, partner_name: safeDisplay(body.partner_name, 160), organization: safeDisplay(body.organization || '', 160), email: safeDisplay(body.email || '', 180).toLowerCase(), phone: safeDisplay(body.phone || '', 60), city_state: safeDisplay(body.city_state || '', 120), language: safeDisplay(body.language || 'English', 60), code, status: 'active', reward_note: pricingLedger().referralRule });
    store.addEvent('referral_created', { code: referral.code, organization: referral.organization }, req);
    res.json({ ok: true, referral: decorateReferral(referral, req) });
  } catch (error) { res.status(500).json({ ok: false, error: error.message }); }
});

function decorateReferral(referral, req) {
  const code = normalizeReferralCode(referral.code || referral.referral_code || '');
  const base = requestBaseUrl(req);
  return { ...referral, code, link: directReferralLink(code, base), tracked_start_link: trackedStartLink(code, base), qr_url: `/api/referrals/${encodeURIComponent(code)}/qr.png`, flyer_url: `/api/referrals/${encodeURIComponent(code)}/flyer.pdf` };
}


// Signed-in referral tools must be registered before the public /api/referrals/:code route.
app.get('/api/referrals/me', requireUser, (req, res) => {
  const user = ensureReferralCode(req.user);
  const code = normalizeReferralCode(user.referral_code);
  const rewards = store.list('referral_rewards', (r) => !r.deleted_at && normalizeReferralCode(r.referrer_code) === code);
  const scans = store.list('qr_scans', (q) => !q.deleted_at && normalizeReferralCode(q.referrer_code) === code);
  const referredUsers = store.list('users', (u) => !u.deleted_at && normalizeReferralCode(u.referred_by_code) === code);
  const referredIds = new Set(referredUsers.map((u) => u.id));
  const cases = store.list('cases', (c) => !c.deleted_at && (normalizeReferralCode(c.referral_code) === code || referredIds.has(c.user_id)));
  const helperStarts = store.list('helper_starts', (h) => !h.deleted_at && normalizeReferralCode(h.helper_code || h.referral_code) === code);
  res.json({ ok: true, referralCode: code, referralLink: directReferralLink(code, requestBaseUrl(req)), trackedStartLink: trackedStartLink(code, requestBaseUrl(req)), qrCodeImageUrl: '/api/referrals/me/qr', flyerPdfUrl: '/api/referrals/me/flyer.pdf', rewards, summary: summarizeRewards(rewards), helperStats: { scans: scans.length, starts: helperStarts.length, accounts: referredUsers.length, cases: cases.length, paidCases: cases.filter((c) => c.payment_status === 'paid').length }, program: pricingLedger() });
});


app.get('/api/referrals/me/qr', requireUser, async (req, res) => {
  const user = ensureReferralCode(req.user);
  const code = normalizeReferralCode(user.referral_code);
  const png = await generateQrPngBuffer(trackedStartLink(code, requestBaseUrl(req), 'community-qr'));
  res.setHeader('Content-Type', 'image/png');
  if (String(req.query.download || '') === '1') res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-community-qr-${code}.png"`);
  res.send(png);
});

app.get('/api/referrals/me/flyer.pdf', requireUser, async (req, res) => {
  const user = ensureReferralCode(req.user);
  const code = normalizeReferralCode(user.referral_code);
  const pdf = await generateReferralFlyerPdf({ code, startLink: trackedStartLink(code, requestBaseUrl(req), 'community-flyer'), partnerName: user.name || user.email });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-community-flyer-${code}.pdf"`);
  res.send(pdf);
});


app.get('/api/referrals/:code', (req, res) => {
  const referral = findReferrerByCode(req.params.code);
  if (!referral) return res.status(404).json({ ok: false, error: 'Referral code not found.' });
  res.json({ ok: true, referral: decorateReferral(referral, req) });
});

app.get('/api/referrals/:code/qr.png', async (req, res) => {
  const referral = findReferrerByCode(req.params.code);
  if (!referral) return res.status(404).send('Referral code not found.');
  const code = normalizeReferralCode(referral.code || referral.referral_code || req.params.code);
  const png = await generateQrPngBuffer(trackedStartLink(code, requestBaseUrl(req), 'community-qr'));
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (String(req.query.download || '') === '1') res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-qr-${code}.png"`);
  res.send(png);
});

app.get('/api/referrals/:code/flyer.pdf', async (req, res) => {
  const referral = findReferrerByCode(req.params.code);
  if (!referral) return res.status(404).send('Referral code not found.');
  const code = normalizeReferralCode(referral.code || referral.referral_code || req.params.code);
  const pdf = await generateReferralFlyerPdf({ code, startLink: trackedStartLink(code, requestBaseUrl(req), 'community-flyer'), partnerName: referral.organization || referral.partner_name || referral.name || '' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="justice-tax-solutions-${code}-flyer.pdf"`);
  res.send(pdf);
});

app.get('/api/platform/free-service-model', (req, res) => res.json(buildFreeServiceModel(process.env)));
app.get('/api/platform/nationwide-freemium', (req, res) => res.json(buildNationwideFreemiumModel(process.env)));
app.get('/api/platform/competitor-comparison', (req, res) => res.json(comparisonSnapshot()));
app.get('/api/platform/state-coverage', (req, res) => {
  const jurisdictions = stateCoverage(process.env);
  const requestedCode = String(req.query.state || req.query.code || '').trim().toUpperCase();
  const coverage = requestedCode ? (jurisdictions.find((item) => item.code === requestedCode) || null) : null;
  res.json({ ok: true, version: NATIONWIDE_FREEMIUM_VERSION, jurisdictions, coverage });
});
app.post('/api/platform/jurisdiction-eligibility', (req, res) => res.json(evaluateNationwideJurisdiction(req.body || {}, process.env)));
app.get('/api/platform/new-york-return-readiness', (req, res) => res.json(newYorkReadinessCatalog()));
app.post('/api/platform/free-eligibility', (req, res) => res.json(evaluateFreeEligibility(req.body || {}, process.env)));
app.get('/api/platform/pricing', (req, res) => res.json(pricingLedger()));
app.get('/api/platform/membership-pricing', (req, res) => res.json({ ok: true, ...professionalMembershipPricing.publicPricingModel(process.env) }));
app.get('/api/platform/start-here', (req, res) => res.json({ ok: true, ...buildV24StartHere({ env: process.env, language: req.query.language }) }));
app.get('/api/platform/pricing-schedule', (req, res) => res.json({ ok: true, version: APP_VERSION, schedule: buildPublicPricingSchedule() }));
app.get('/api/platform/freemium-service-ladder', (req, res) => res.json({ ok: true, version: APP_VERSION, services: FREEMIUM_SERVICE_LADDER, pricing_rule: 'Exact scope and price are shown before checkout; free work is preserved if an optional upgrade is declined.' }));
app.get('/api/platform/form-pricing-matrix', (req, res) => res.json({ ok: true, version: APP_VERSION, formPricingMatrix: buildPublicPricingSchedule().formPricingMatrix, returnAddOns: buildPublicPricingSchedule().returnAddOns }));
app.get('/api/platform/review-level-pricing', (req, res) => res.json({ ok: true, version: APP_VERSION, reviewLevelPricing: buildReviewLevelPricing() }));
app.post('/api/platform/review-level-routing', (req, res) => res.json({ ok: true, version: APP_VERSION, routing: recommendReviewLevel(req.body || {}) }));
app.post('/api/platform/service-price-estimate', (req, res) => res.json({ ok: true, version: APP_VERSION, estimate: estimatePrice(req.body || {}) }));
app.get('/api/platform/competitor-market-research', (req, res) => res.json({ ok: true, version: APP_VERSION, research: buildCompetitorMarketResearch() }));
app.get('/api/platform/live-online-consultation-products', (req, res) => res.json({ ok: true, version: APP_VERSION, products: buildLiveOnlineConsultationProducts(), professionalSessionProducts: buildProfessionalSessionProducts() }));
app.get('/api/platform/professional-session-products', (req, res) => res.json({ ok: true, version: APP_VERSION, products: buildProfessionalSessionProducts() }));
app.get('/api/platform/professional-operations-policy', (req, res) => res.json({ ok: true, version: APP_VERSION, policy: PROFESSIONAL_OPERATIONS_POLICY, credentialRequirementMatrix: CREDENTIAL_REQUIREMENT_MATRIX, signoffTypes: SIGNOFF_TYPES }));
app.get('/api/platform/calendar-integration-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildCalendarIntegrationGuide() }));
app.get('/api/platform/appointment-options', (req, res) => res.json({ ok: true, version: APP_VERSION, options: buildAppointmentOptions({}) }));
app.post('/api/platform/live-consultation-estimate', (req, res) => res.json({ ok: true, version: APP_VERSION, estimate: estimateLiveConsultation(req.body || {}) }));
app.post('/api/platform/professional-session-estimate', (req, res) => res.json({ ok: true, version: APP_VERSION, estimate: estimateProfessionalSession(req.body || {}) }));
app.get('/api/staff/pricing-guide', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildStaffPricingGuide(), schedule: buildPublicPricingSchedule() }));
app.get('/api/platform/referral-ledger', (req, res) => res.json(pricingLedger()));
app.get('/api/platform/io-reference-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, ...ioReferenceAuditForTaxBuild() }));
app.get('/api/tax/forms', (req, res) => res.json({ ok: true, version: APP_VERSION, summary: catalogSummary(), forms: TAX_FORM_CATALOG }));
app.get('/api/tax/workflow-coverage', (req, res) => res.json({ ok: true, version: APP_VERSION, summary: catalogSummary(), workflows: workflowCoverage() }));
app.get('/api/platform/production-readiness', (req, res) => res.json({ ok: true, version: APP_VERSION, readiness: productionReadinessSummary(), schema: store.currentSchemaSummary(), review_roles: REVIEW_ROLES, review_tiers: REVIEW_TIERS, role_permissions: ROLE_PERMISSIONS, compliance_requirements: PREPARER_COMPLIANCE_REQUIREMENTS }));
app.get('/api/platform/review-roles', (req, res) => res.json({ ok: true, version: APP_VERSION, review_roles: REVIEW_ROLES, review_tiers: REVIEW_TIERS, compliance_requirements: PREPARER_COMPLIANCE_REQUIREMENTS }));
app.get('/api/platform/payment-status', (req, res) => res.json({ ok: true, version: APP_VERSION, stripe_configured: Boolean(stripe), webhook_configured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), success_url: PAYMENT_SUCCESS_URL, cancel_url: PAYMENT_CANCEL_URL }));
app.get('/api/platform/payment-quote-email-workflow', (req, res) => res.json({ ok: true, version: APP_VERSION, workflow: buildPaymentQuoteEmailWorkflow({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET) }) }));
app.get('/api/platform/transactional-message-policy', (req, res) => res.json({ ok: true, version: APP_VERSION, policy: PAYMENT_QUOTE_EMAIL_POLICY, templates: TRANSACTIONAL_EMAIL_TEMPLATES_V2, workflow: buildPaymentQuoteEmailWorkflow({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET) }) }));
app.get('/api/platform/marketing-conversion-plan', (req, res) => res.json({ ok: true, version: APP_VERSION, plan: buildMarketingConversionPlan() }));
app.get('/api/platform/marketing-pages', (req, res) => res.json({ ok: true, version: APP_VERSION, pages: listMarketingPages() }));
app.get('/api/platform/marketing-page/:slug', (req, res) => {
  const page = getMarketingPage(String(req.params.slug || ''));
  if (!page) return res.status(404).json({ ok: false, error: 'Marketing page not found.' });
  res.json({ ok: true, version: APP_VERSION, page });
});
app.get('/api/platform/campaign-landing-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: buildCampaignLandingChecklist(String(req.query.slug || '')) }));
app.get('/api/platform/seo-service-page-roadmap', (req, res) => res.json({ ok: true, version: APP_VERSION, roadmap: buildSeoServicePageRoadmap() }));
app.get('/api/platform/analytics-event-taxonomy', (req, res) => res.json({ ok: true, version: APP_VERSION, taxonomy: ANALYTICS_EVENT_TAXONOMY, campaign_fields: CAMPAIGN_FIELDS, plan: buildAnalyticsImplementationPlan() }));

app.post('/api/analytics/events', (req, res) => {
  const body = req.body || {};
  const eventKey = safeDisplay(body.event_key || body.event || 'site_event', 100).replace(/[^a-zA-Z0-9_.-]/g, '_');
  const payload = sanitizeAnalyticsPayload({ ...(body.payload || {}), source: body.source, medium: body.medium, campaign: body.campaign, landing_page: body.landing_page, conversion_intent: body.conversion_intent, page: body.page || body.path || '' });
  const event = store.addEvent(`analytics_${eventKey}`, payload, req);
  res.json({ ok: true, version: APP_VERSION, event_id: event.id, recorded: true, no_sensitive_details_policy: buildAnalyticsImplementationPlan().event_policy });
});

app.get('/api/staff/cockpit', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, cockpit: buildStaffCockpit(store) }));
app.get('/api/staff/analytics-funnel', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, funnel: buildConversionFunnel(store) }));
app.get('/api/staff/marketing-attribution', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, attribution: buildMarketingAttribution(store) }));
app.get('/api/staff/operational-alerts', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, alerts: buildOperationalAlerts(store) }));

function pilotReleaseReports() {
  return {
    securityBlockers: buildSecurityLaunchBlockers({ store }),
    form9465Ready: build9465OutputReadiness({ store }),
    professionalProducts: buildProfessionalSessionProducts(),
    marketingPages: listMarketingPages().length,
    staffCockpitReady: true
  };
}

app.get('/api/platform/private-pilot-release-candidate', (req, res) => res.json({ ok: true, version: APP_VERSION, candidate: buildPrivatePilotReleaseCandidate({ store, reports: pilotReleaseReports() }) }));
app.get('/api/platform/private-pilot-go-no-go', (req, res) => res.json({ ok: true, version: APP_VERSION, report: buildPrivatePilotGoNoGoReport({ store, reports: pilotReleaseReports() }) }));
app.get('/api/platform/private-pilot-regression-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, regression: buildPrivatePilotRegressionChecklist({ store }) }));
app.get('/api/platform/private-pilot-scenario-matrix', (req, res) => res.json({ ok: true, version: APP_VERSION, scenarios: buildPilotUserScenarioMatrix() }));
app.get('/api/platform/compliance-copy-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildComplianceCopyAudit() }));
app.get('/api/platform/pilot-marketing-safety-review', (req, res) => res.json({ ok: true, version: APP_VERSION, review: buildPilotMarketingSafetyReview({ store }) }));
app.get('/api/platform/public-launch-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildPublicLaunchAudit({ store }) }));
app.get('/api/platform/public-launch-action-plan', (req, res) => res.json({ ok: true, version: APP_VERSION, action_plan: buildPublicLaunchActionPlan({ store }) }));
app.get('/api/platform/public-launch-completion-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildPublicLaunchCompletionAudit({ store }) }));
app.get('/api/tax/tax-notice-next-step-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildTaxNoticeNextStepGuide(req.query || {}) }));
app.get('/api/tax/taxpayer-action-center', (req, res) => res.json({ ok: true, version: APP_VERSION, action_center: buildTaxpayerActionCenter() }));
app.get('/api/tax/document-safety-center', (req, res) => res.json({ ok: true, version: APP_VERSION, document_safety_center: buildDocumentSafetyCenter() }));
app.get('/api/platform/public-launch-closeout-plan', (req, res) => res.json({ ok: true, version: APP_VERSION, closeout_plan: buildPublicLaunchCloseoutPlan() }));
app.post('/api/tax/review-level-self-check', (req, res) => res.json({ ok: true, version: APP_VERSION, self_check: buildReviewLevelSelfCheck(req.body || {}) }));
app.get('/api/tax/urgency-triage-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildTaxUrgencyTriageGuide() }));
app.post('/api/tax/urgency-triage', (req, res) => res.json({ ok: true, version: APP_VERSION, triage: buildTaxUrgencyTriage(req.body || {}) }));
app.get('/api/platform/public-launch-roadmap', (req, res) => res.json({ ok: true, version: APP_VERSION, roadmap: buildPublicLaunchRoadmap() }));
app.get('/api/platform/owner-public-launch-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: buildOwnerPublicLaunchChecklist() }));
app.get('/api/platform/real-user-launch-readiness', (req, res) => res.json({ ok: true, version: APP_VERSION, readiness: buildRealUserLaunchReadiness() }));
app.get('/api/platform/first-real-user-operating-plan', (req, res) => res.json({ ok: true, version: APP_VERSION, operating_plan: buildFirstRealUserOperatingPlan() }));
app.post('/api/tax/real-user-safety-check', (req, res) => res.json({ ok: true, version: APP_VERSION, safety_check: buildRealUserSafetyCheck(req.body || {}) }));
app.get('/api/platform/real-user-go-live-gate', (req, res) => res.json({ ok: true, version: APP_VERSION, gate: buildRealUserGoLiveGate() }));
app.get('/api/platform/launch-day-runbook', (req, res) => res.json({ ok: true, version: APP_VERSION, runbook: buildLaunchDayRunbook() }));
app.get('/api/tax/first-public-user-start-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildFirstPublicUserStartGuide() }));
app.post('/api/tax/pre-submit-real-user-check', (req, res) => res.json({ ok: true, version: APP_VERSION, check: buildPreSubmitRealUserCheck(req.body || {}) }));
app.get('/api/tax/safe-tax-summary-builder-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildSafeTaxSummaryBuilderGuide() }));
app.post('/api/tax/safe-tax-summary', (req, res) => res.json({ ok: true, version: APP_VERSION, summary: buildSafeTaxSummary(req.body || {}) }));
app.get('/api/platform/public-launch-final-readiness-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: buildPublicLaunchFinalReadinessChecklist() }));
app.get('/api/tax/after-you-start-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildAfterYouStartGuide() }));
app.post('/api/tax/post-submit-expectation-check', (req, res) => res.json({ ok: true, version: APP_VERSION, check: buildPostSubmitExpectationCheck(req.body || {}) }));
app.get('/api/staff/first-case-followup-board', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, board: buildFirstCaseFollowupBoard({ store }) }));
app.get('/api/tax/first-user-feedback-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildFirstUserFeedbackGuide() }));
app.post('/api/tax/first-user-feedback', (req, res) => {
  const feedback = buildFirstUserFeedbackRecord(req.body || {});
  const record = store.insert('first_user_feedback', feedback);
  store.addEvent('first_user_feedback_received', {
    feedback_id: record.id,
    lane: record.lane,
    sensitive_data_attempt: record.sensitive_data_attempt,
    urgent_or_high_risk_signal: record.urgent_or_high_risk_signal,
    government_or_law_firm_confusion: record.government_or_law_firm_confusion,
    final_action_confusion: record.final_action_confusion
  }, req);
  res.json({ ok: true, version: APP_VERSION, feedback: record, guide: buildFirstUserFeedbackGuide() });
});
app.get('/api/staff/first-user-feedback-board', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, board: buildFirstUserFeedbackBoard({ store }) }));

app.get('/api/platform/final-controlled-launch-closeout', (req, res) => res.json({ ok: true, version: APP_VERSION, closeout: buildFinalControlledPublicLaunchCloseout({ store, env: process.env }) }));
app.get('/api/platform/deployment-preparation-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: buildDeploymentPreparationChecklist(process.env) }));
app.get('/api/platform/public-navigation-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildPublicNavigationAudit() }));
app.get('/api/platform/compliance-source-freshness', (req, res) => res.json({ ok: true, version: APP_VERSION, sources: buildComplianceSourceFreshness() }));
app.get('/api/platform/privacy-safe-analytics-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildPrivacySafeAnalyticsAudit() }));
app.get('/api/platform/first-cohort-operating-guide', (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildFirstCohortStaffOperatingGuide({ store }) }));
app.get('/api/staff/first-cohort-operating-guide', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, guide: buildFirstCohortStaffOperatingGuide({ store }) }));

app.get('/api/platform/user-value-polish-plan', (req, res) => res.json({ ok: true, version: APP_VERSION, plan: buildUserValuePolishPlan({ store }) }));
app.get('/api/platform/launch-conversion-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: buildLaunchConversionChecklist(), trust_and_safety_copy: buildTrustAndSafetyCopyMatrix() }));
app.get('/api/platform/version-packaging-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildVersionPackagingAudit() }));
app.get('/api/platform/staff-public-separation-audit', (req, res) => res.json({ ok: true, version: APP_VERSION, audit: buildStaffPublicSeparationAudit() }));
app.get('/api/staff/public-launch-control-room', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, control_room: buildStaffPublicLaunchControlRoom({ store }) }));
app.post('/api/staff/public-launch-decision', requireStaff, (req, res) => { const decision = recordPublicLaunchDecision({ store, body: req.body || {}, user: req.user }); store.addEvent('public_launch_decision_recorded', { decision_id: decision.id, status: decision.status, scope: decision.scope }, req); res.json({ ok: true, version: APP_VERSION, decision }); });
app.get('/api/staff/private-pilot-release-packet', requireStaff, (req, res) => res.json({ ok: true, version: APP_VERSION, packet: buildPilotReleasePacket({ store, reports: pilotReleaseReports() }) }));
app.post('/api/staff/private-pilot-release-decision', requireStaff, (req, res) => {
  const user = currentUser(req) || { id: 'admin-token', email: 'staff/admin token' };
  const event = recordPilotReleaseDecision(store, req.body || {}, user);
  store.addEvent('private_pilot_release_decision_recorded', { event_id: event.id, status_key: event.status_key, status: event.status }, req);
  res.json({ ok: true, version: APP_VERSION, event, candidate: buildPrivatePilotReleaseCandidate({ store, reports: pilotReleaseReports() }) });
});
app.get('/api/platform/client-consent-model', (req, res) => res.json({ ok: true, version: APP_VERSION, consent_model: CLIENT_CONSENT_MODEL }));
app.get('/api/platform/live-readiness', (req, res) => res.json({ ok: true, version: APP_VERSION, readiness: buildLiveReadiness({ store, configuredVendors: configuredVendors() }), production_readiness: productionReadinessSummary() }));
app.get('/api/platform/live-user-journey', (req, res) => res.json({ ok: true, version: APP_VERSION, service_levels: LIVE_SERVICE_LEVELS, client_journey: LIVE_CLIENT_JOURNEY, operating_policies: OPERATING_POLICIES, audit: buildLaunchPolishAudit({ store, configuredVendors: configuredVendors() }) }));
app.post('/api/platform/service-fit', (req, res) => res.json({ ok: true, version: APP_VERSION, service_fit: chooseServiceFit(req.body || {}) }));
app.get('/api/platform/competitor-intelligence', (req, res) => res.json({ ok: true, version: APP_VERSION, summary: competitorSummary(), competitor_map: COMPETITOR_MAP, workflow_patterns: WORKFLOW_PATTERNS, inspiration_ledger: FEATURE_INSPIRATION_LEDGER, market_research: buildCompetitorMarketResearch(), live_online_products: buildLiveOnlineConsultationProducts(), professional_session_products: buildProfessionalSessionProducts() }));
app.get('/api/platform/workflow-patterns', (req, res) => res.json({ ok: true, version: APP_VERSION, workflow_patterns: WORKFLOW_PATTERNS }));
app.get('/api/tax/problem-playbooks', (req, res) => res.json({ ok: true, version: APP_VERSION, playbooks: TAX_PROBLEM_PLAYBOOKS }));
app.get('/api/tax/forms-upload-tomorrow-checklist', (req, res) => res.json({ ok: true, version: APP_VERSION, checklist: TOMORROW_FORM_UPLOAD_CHECKLIST }));
app.get('/api/tax/document-types', (req, res) => res.json({ ok: true, version: APP_VERSION, document_types: TAX_DOCUMENT_TYPES, field_fill_targets: FIELD_FILL_TARGETS }));
app.get('/api/tax/notice-catalog', (req, res) => res.json({ ok: true, version: APP_VERSION, summary: noticeCatalogSummary(), notices: NOTICE_ACTION_CATALOG }));



app.get('/api/tax/official-form-download-vs-upload-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: buildDownloadVsUploadGuide(), policy: FORM_SOURCE_COLLECTION_POLICY });
});

app.get('/api/tax/official-url-discovery-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: buildOfficialUrlDiscoveryGuide(), capture_guide: buildOfficialUrlCaptureGuide() });
});

app.get('/api/tax/official-url-capture-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: buildOfficialUrlCaptureGuide(), inventory: buildOfficialSourceInventory(store).summary });
});

app.get('/api/tax/official-source-catalog', (req, res) => {
  const sources = officialSourceCatalog({ agency: req.query.agency || '', wave: req.query.wave || '', form_number: req.query.form_number || '' });
  res.json({ ok: true, version: APP_VERSION, summary: { total: sources.length, catalog_total: OFFICIAL_FORM_SOURCE_CATALOG.length }, sources, policy: FORM_SOURCE_COLLECTION_POLICY });
});

app.get('/api/tax/official-source-inventory', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, inventory: buildOfficialSourceInventory(store) });
});

app.get('/api/tax/official-form-controlled-mapping-plan', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, plan: buildControlledMappingPlan(store) });
});

app.post('/api/admin/official-source-catalog/seed', adminGuard, (req, res) => {
  const result = seedOfficialSourceCatalog(store, { agency: req.body.agency || '', wave: req.body.wave || '', form_number: req.body.form_number || '', notes: req.body.notes || '', added_from: 'admin_seed_v0.1.29' });
  store.addEvent('official_source_catalog_seeded', { inserted_count: result.inserted_count, existing_count: result.existing_count, total_selected: result.total_selected, agency: req.body.agency || '', wave: req.body.wave || '' }, req);
  res.json({ ok: true, version: APP_VERSION, result });
});

app.post('/api/admin/official-form-sources', adminGuard, (req, res) => {
  const body = req.body || {};
  const record = createOfficialSourceRecord(store, body, { id: 'admin-token' });
  store.addEvent('official_form_source_registered', { source_id: record.id, agency: record.agency, form_number: record.form_number, source_status: record.source_status }, req);
  res.json({ ok: true, version: APP_VERSION, source: record, mapping_draft: buildSourceDrivenMappingDraft(record) });
});

app.get('/api/staff/official-form-sources', requireStaff, (req, res) => {
  const sources = listOfficialFormSources(store, { agency: req.query.agency || '', status: req.query.status || '', needs_pdf: req.query.needs_pdf || '' });
  res.json({ ok: true, version: APP_VERSION, summary: { total: sources.length }, sources });
});

app.get('/api/staff/official-form-sources/:id/mapping-draft', requireStaff, (req, res) => {
  const source = store.find('official_form_sources', (item) => item.id === req.params.id && !item.deleted_at);
  if (!source) return res.status(404).json({ ok: false, error: 'Official form source record not found.' });
  res.json({ ok: true, version: APP_VERSION, source, mapping_draft: buildSourceDrivenMappingDraft(source), stages: CONTROLLED_MAPPING_STAGES });
});

app.post('/api/admin/official-form-sources/:id/capture-pdf', adminGuard, async (req, res) => {
  const body = req.body || {};
  const result = await captureOfficialPdfFromSource(store, req.params.id, { dryRun: body.dry_run === true || body.dry_run === 'true', force: body.force === true || body.force === 'true' });
  store.addEvent('official_form_url_capture_requested', { source_id: req.params.id, result_status: result.status, ok: Boolean(result.ok), dry_run: body.dry_run === true || body.dry_run === 'true' }, req);
  res.status(result.ok ? 200 : 400).json({ ...result, version: APP_VERSION });
});

app.post('/api/admin/official-source-url/validate', adminGuard, (req, res) => {
  const body = req.body || {};
  res.json({ ok: true, version: APP_VERSION, validation: validateOfficialSourceUrl(body.url || body.source_url || body.pdf_url || '', body.agency || '') });
});

app.get('/api/tax/official-form-upload-guide', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, guide: uploadReadinessGuide(), sources: [
    { agency: 'IRS', official_site: 'irs.gov/forms-instructions', purpose: 'current IRS forms, instructions, and publications' },
    { agency: 'NYS', official_site: 'tax.ny.gov/forms', purpose: 'New York State current and prior-year tax forms' },
    { agency: 'NYC', official_site: 'nyc.gov/site/finance/taxes/business.page', purpose: 'New York City Department of Finance business/excise tax forms' }
  ] });
});

app.get('/api/tax/official-forms', (req, res) => {
  const agency = String(req.query.agency || '').toUpperCase();
  const taxYear = String(req.query.tax_year || '');
  const forms = store.list('official_forms', (form) => {
    if (form.deleted_at) return false;
    if (agency && form.agency !== agency) return false;
    if (taxYear && String(form.tax_year || '') !== taxYear) return false;
    return true;
  }).sort((a, b) => Number(a.mapping_priority || 99) - Number(b.mapping_priority || 99) || String(a.form_number).localeCompare(String(b.form_number)));
  res.json({ ok: true, version: APP_VERSION, summary: { total: forms.length, priority_summary: formPrioritySummary(forms) }, forms: forms.map((form) => ({ ...form, storage_path: undefined })) });
});

app.get('/api/tax/official-form-roadmap', (req, res) => {
  const forms = store.list('official_forms', (form) => !form.deleted_at);
  res.json({ ok: true, version: APP_VERSION, waves: FIRST_FORM_WAVES, uploaded_summary: formPrioritySummary(forms), mapping_policy: FIELD_MAPPING_POLICY, next_best_uploads: uploadReadinessGuide().what_to_upload_now });
});


app.post('/api/admin/official-form-pdfs', adminGuard, upload.array('pdfs', 10), (req, res) => {
  const files = req.files || [];
  const options = {
    agency: safeDisplay(req.body.agency || '', 20).toUpperCase(),
    taxYear: safeDisplay(req.body.tax_year || '', 12),
    sourceUrl: safeDisplay(req.body.source_url || '', 500),
    notes: safeDisplay(req.body.notes || '', 1000),
    packageName: safeDisplay(req.body.package_name || '', 180),
    uploadedByUserId: 'admin-token'
  };
  try {
    const result = ingestOfficialPdfUploads(store, files, options);
    if (!result.ok) return res.status(400).json({ ok: false, version: APP_VERSION, error: result.error, skipped: result.skipped || [] });
    for (const form of result.forms || []) {
      store.addEvent('official_form_pdf_ingested', { official_form_id: form.id, agency: form.agency, form_number: form.form_number, tax_year: form.tax_year, sha256: form.sha256, client_output_allowed: false }, req);
    }
    res.json({ ok: true, version: APP_VERSION, result, mapping_queue_count: mappingQueue(store).length });
  } catch (error) {
    store.addEvent('official_form_pdf_ingestion_error', { message: error.message }, req);
    res.status(400).json({ ok: false, version: APP_VERSION, error: error.message });
  }
});

app.post('/api/admin/official-form-zips', adminGuard, upload.array('archives', 10), (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ ok: false, error: 'Upload one or more ZIP files in the archives field.' });
  const options = {
    agency: safeDisplay(req.body.agency || '', 20).toUpperCase(),
    taxYear: safeDisplay(req.body.tax_year || '', 12),
    sourceUrl: safeDisplay(req.body.source_url || '', 500),
    notes: safeDisplay(req.body.notes || '', 1000),
    uploadedByUserId: 'admin-token'
  };
  const results = [];
  try {
    for (const file of files) {
      if (!/\.zip$/i.test(file.originalname || '') && !/zip/i.test(file.mimetype || '')) {
        results.push({ original_name: file.originalname, ok: false, error: 'Skipped non-ZIP upload.' });
        continue;
      }
      const result = ingestOfficialFormsZip(store, file, options);
      results.push({ ok: true, duplicate: result.duplicate, package: result.package, pdf_count: result.forms.length, skipped_count: (result.skipped || []).length, priority_summary: formPrioritySummary(result.forms) });
      store.addEvent('official_form_zip_ingested', { package_id: result.package.id, original_name: file.originalname, pdf_count: result.forms.length, duplicate: result.duplicate, agency: options.agency, tax_year: options.taxYear }, req);
    }
    res.json({ ok: true, version: APP_VERSION, results, mapping_queue_count: mappingQueue(store).length });
  } catch (error) {
    store.addEvent('official_form_zip_ingestion_error', { message: error.message }, req);
    res.status(400).json({ ok: false, error: error.message, results });
  }
});

app.get('/api/staff/form-mapping-queue', requireStaff, (req, res) => {
  const queue = mappingQueue(store, { agency: req.query.agency || '', onlyNeedsReview: req.query.all !== 'true' });
  res.json({ ok: true, version: APP_VERSION, summary: { total: queue.length, priority_summary: formPrioritySummary(queue) }, queue: queue.map((form) => ({ ...form, storage_path: undefined })) });
});

app.get('/api/staff/official-forms/:id/mapping-draft', requireStaff, (req, res) => {
  const form = store.find('official_forms', (item) => item.id === req.params.id && !item.deleted_at);
  if (!form) return res.status(404).json({ ok: false, error: 'Official form not found.' });
  res.json({ ok: true, version: APP_VERSION, form: { ...form, storage_path: undefined }, mapping_draft: buildMappingDraft(form), policy: FIELD_MAPPING_POLICY });
});

app.post('/api/staff/official-forms/:id/mapping-status', requireStaff, (req, res) => {
  const form = store.find('official_forms', (item) => item.id === req.params.id && !item.deleted_at);
  if (!form) return res.status(404).json({ ok: false, error: 'Official form not found.' });
  const allowed = new Set(['not_started','source_verified','fields_extracted','mapping_in_progress','sample_pdf_testing','mapped_verified','deferred_not_needed','needs_newer_official_source','blocked_unofficial_or_unclear']);
  const mappingStatus = allowed.has(String(req.body.mapping_status || '')) ? String(req.body.mapping_status) : form.mapping_status || 'not_started';
  const updated = store.update('official_forms', form.id, {
    mapping_status: mappingStatus,
    field_map_status: safeDisplay(req.body.field_map_status || form.field_map_status || '', 80),
    fillable_pdf_status: safeDisplay(req.body.fillable_pdf_status || form.fillable_pdf_status || '', 80),
    source_verified_by: req.staff.id,
    source_verified_at: mappingStatus === 'source_verified' || mappingStatus === 'mapped_verified' ? new Date().toISOString() : form.source_verified_at || '',
    mapping_notes: safeDisplay(req.body.mapping_notes || '', 2000),
    can_drive_client_output: mappingStatus === 'mapped_verified',
    release_status: mappingStatus === 'mapped_verified' ? 'usable_after_case_specific_professional_review' : 'not_usable_for_client_output_until_mapped_and_verified'
  });
  store.insert('official_form_mappings', {
    official_form_id: form.id,
    mapping_status: mappingStatus,
    field_map_status: updated.field_map_status,
    fillable_pdf_status: updated.fillable_pdf_status,
    notes: updated.mapping_notes,
    staff_id: req.staff.id,
    policy_snapshot: FIELD_MAPPING_POLICY
  });
  store.addEvent('official_form_mapping_status_updated', { official_form_id: form.id, form_number: form.form_number, mapping_status: mappingStatus }, req);
  res.json({ ok: true, form: { ...updated, storage_path: undefined }, mapping_draft: buildMappingDraft(updated) });
});

app.get('/api/staff/official-forms/:id/download', requireStaff, (req, res) => {
  const form = store.find('official_forms', (item) => item.id === req.params.id && !item.deleted_at);
  if (!form || !form.storage_path || !fs.existsSync(form.storage_path)) return res.status(404).json({ ok: false, error: 'Official form file not found.' });
  store.logAccess('official_form_downloaded', { official_form_id: form.id, form_number: form.form_number, agency: form.agency, staff_id: req.staff.id }, req);
  res.setHeader('Content-Type', form.mime_type || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${String(form.file_name || form.stored_name || 'official-form.pdf').replace(/"/g, '')}"`);
  fs.createReadStream(form.storage_path).pipe(res);
});

app.get('/api/admin/live-ai-status', adminGuard, async (req, res) => {
  const configured = configuredVendors();
  res.json({ ok: true, version: APP_VERSION, configured, live_ai_enabled: configured.length > 0, note: 'No API keys are returned. v0.1.29 reports configuration only; deep provider ping can be enabled later.' });
});

app.get('/api/admin/cases', adminGuard, (req, res) => res.json({ ok: true, cases: store.list('cases').slice(0, Number(req.query.limit) || 200) }));
app.get('/api/admin/referrals', adminGuard, (req, res) => res.json({ ok: true, referrals: store.list('referrals').slice(0, Number(req.query.limit) || 200), users_with_referrals: store.list('users').filter((u) => u.referral_code).map(publicUser) }));
app.get('/api/admin/events', adminGuard, (req, res) => res.json({ ok: true, events: store.list('events').slice(0, Number(req.query.limit) || 200) }));
app.get('/api/admin/access-logs', adminGuard, (req, res) => res.json({ ok: true, access_logs: store.list('access_logs').slice(0, Number(req.query.limit) || 200) }));

app.get('/api/staff/task-board', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at).slice(0, Number(req.query.limit) || 200);
  const manualTasks = store.list('tasks', (t) => !t.deleted_at);
  const board = mergeTaskBoard({ cases, manualTasks });
  const openCount = board.reduce((sum, lane) => sum + lane.tasks.filter((t) => !['done','closed','cancelled'].includes(String(t.status || 'open'))).length, 0);
  res.json({ ok: true, version: APP_VERSION, open_count: openCount, board });
});

app.post('/api/staff/cases/:id/task', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const label = safeDisplay((req.body || {}).label || '', 500);
  if (!label) return res.status(400).json({ ok: false, error: 'Task label is required.' });
  const task = store.insert('tasks', { id: `task_${uuidv4()}`, case_id: c.id, lane: safeDisplay((req.body || {}).lane || 'manual', 80), label, status: 'open', priority: safeDisplay((req.body || {}).priority || 'normal', 40), assigned_to: safeDisplay((req.body || {}).assigned_to || '', 120), created_by: (req.staff || req.user).id });
  store.addEvent('staff_manual_task_created', { case_id: c.id, task_id: task.id, lane: task.lane }, req);
  res.json({ ok: true, task });
});

app.post('/api/staff/tasks/:id/status', requireStaff, (req, res) => {
  const task = store.find('tasks', (t) => t.id === req.params.id && !t.deleted_at);
  if (!task) return res.status(404).json({ ok: false, error: 'Task not found.' });
  const allowed = new Set(['open','in_progress','waiting_on_client','waiting_on_professional','done','closed','cancelled']);
  const status = allowed.has(String((req.body || {}).status || '')) ? String(req.body.status) : 'open';
  const updated = store.update('tasks', task.id, { status, staff_note: safeDisplay((req.body || {}).staff_note || '', 1000), updated_by: (req.staff || req.user).id });
  store.addEvent('staff_task_status_updated', { task_id: task.id, status }, req);
  res.json({ ok: true, task: updated });
});

app.get('/api/staff/live-operations', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at);
  const readiness = buildLiveReadiness({ store, configuredVendors: configuredVendors() });
  const caseReadiness = cases.slice(0, 200).map((c) => ({ case_id: c.id, email: c.email, pathway: c.pathway, risk_level: c.risk_level, status: c.status, client_readiness: buildCaseClientReadiness(c) }));
  const blockedCases = caseReadiness.filter((c) => c.client_readiness.blockers.length);
  res.json({ ok: true, version: APP_VERSION, readiness, blocked_case_count: blockedCases.length, blocked_cases: blockedCases.slice(0, 100), launch_mode: process.env.LIVE_PAYING_USERS_ENABLED === 'true' ? 'enabled' : 'disabled' });
});


app.get('/api/staff/sla-board', requireStaff, (req, res) => {
  const board = buildStaffSlaBoard(store.list('cases').slice(0, 500));
  res.json({ ok: true, version: APP_VERSION, board });
});

app.post('/api/staff/cases/:id/contact-attempt', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const method = safeDisplay((req.body || {}).method || 'email', 60);
  const outcome = safeDisplay((req.body || {}).outcome || 'message_left_or_sent', 120);
  const note = safeDisplay((req.body || {}).note || '', 1200);
  const contact = store.insert('contact_attempts', { id: `contact_${uuidv4()}`, case_id: c.id, staff_user_id: req.user.id, staff_email: req.user.email, method, outcome, note });
  const updated = store.update('cases', c.id, { last_contact_attempt_at: new Date().toISOString(), last_contact_attempt_method: method, last_contact_attempt_outcome: outcome });
  store.addEvent('staff_contact_attempt_logged', { case_id: c.id, method, outcome }, req);
  res.json({ ok: true, case: publicCaseSummary(updated || c), contact_attempt: contact });
});

app.get('/api/staff/overview', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at);
  const rewards = store.list('referral_rewards', (r) => !r.deleted_at);
  res.json({ ok: true, version: APP_VERSION, lanes: { urgent: cases.filter((c) => c.risk_level === 'high').length, submitted: cases.filter((c) => String(c.status || '').includes('review')).length, paid: cases.filter((c) => c.payment_status === 'paid').length, notices: cases.filter((c) => c.pathway === 'notice-help').length, taxDebt: cases.filter((c) => c.pathway === 'tax-debt').length, referralsPending: rewards.filter((r) => ['pending','needs_review','held'].includes(String(r.status || ''))).length, reviewRequests: store.list('review_requests', (r) => !r.deleted_at).length, unreleased: cases.filter((c) => c.release_status !== 'released_to_client' && String(c.status || '').includes('review')).length }, pricing: pricingLedger(), storage: store.storageSummary(), readiness: productionReadinessSummary() });
});

app.get('/api/staff/professional-calendar-configs', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, calendars: listProfessionalCalendarConfigs(store) });
});

app.post('/api/staff/professional-calendar-configs', requireStaff, (req, res) => {
  const record = professionalCalendarRecord(req.body || {}, req.staff || {});
  const saved = store.insert('professional_calendar_configs', record);
  store.addEvent('professional_calendar_config_saved', { calendar_config_id: saved.id, professional_id: saved.professional_id, provider: saved.professional_calendar_provider }, req);
  res.json({ ok: true, version: APP_VERSION, calendar_config: saved, guide: buildCalendarIntegrationGuide() });
});

app.get('/api/staff/appointment-scheduling-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: buildAppointmentSchedulingBoard(store) });
});

app.get('/api/staff/payment-operations-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: buildPaymentOperationsBoard(store), workflow: buildPaymentQuoteEmailWorkflow({ stripeConfigured: Boolean(stripe), webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET) }) });
});

app.post('/api/staff/cases/:id/quote', requireStaff, async (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const product = commercialTerms.normalizeServiceKey(safeDisplay((req.body || {}).product_type || c.selected_tier || c.review_recommended_product || 'notice_action_plan', 80));
  const tier = pricingTierForProduct(product);
  const quote = createQuoteRecord(store, { caseData: c, user: {}, body: { ...(req.body || {}), product_type: product, status: safeDisplay((req.body || {}).status || 'sent', 80) }, tier, createdBy: req.staff });
  const updated = store.update('cases', c.id, { quote_status: quote.status, quote_request_id: quote.id, selected_tier: quote.product_type || c.selected_tier || '', quoted_amount_cents: quote.amount_total_cents, status: quote.status === 'sent' ? 'quote_sent_to_customer' : c.status }) || c;
  const msg = createSafeMessageEvent(store, { caseData: updated, templateKey: 'quote_ready', payload: { quote_id: quote.id }, actor: req.staff, status: 'queued_manual_send' });
  store.addEvent('staff_quote_created', { case_id: c.id, quote_id: quote.id, product_type: quote.product_type, amount_total_cents: quote.amount_total_cents }, req);
  await sendCaseTransactionalEmail(updated, 'quote_ready', `/engagement.html?case=${encodeURIComponent(c.id)}&service=${encodeURIComponent(quote.product_type || '')}`, req, { quote_id: quote.id, product_type: quote.product_type });
  res.json({ ok: true, version: APP_VERSION, case: publicCaseSummary(updated), quote, queued_message: msg, payment_summary: buildCasePaymentSummary(store, c.id) });
});

app.post('/api/staff/quotes/:id/status', requireStaff, (req, res) => {
  const quote = store.find('quotes', (q) => q.id === req.params.id && !q.deleted_at);
  if (!quote) return res.status(404).json({ ok: false, error: 'Quote not found.' });
  const allowed = new Set(['draft','sent','customer_approved','customer_declined','expired','converted_to_payment_request','paid','cancelled','refunded','voided']);
  const status = allowed.has(String((req.body || {}).status || '')) ? String((req.body || {}).status) : quote.status;
  const patch = { status, staff_note: safeDisplay((req.body || {}).staff_note || '', 1200), updated_by: req.staff.id };
  const updated = store.update('quotes', quote.id, patch);
  if (updated && updated.case_id) store.update('cases', updated.case_id, { quote_status: updated.status, status: updated.status === 'customer_approved' ? 'quote_approved_payment_needed' : (updated.status === 'sent' ? 'quote_sent_to_customer' : undefined) });
  store.addEvent('staff_quote_status_updated', { quote_id: quote.id, status }, req);
  res.json({ ok: true, version: APP_VERSION, quote: updated });
});

app.post('/api/staff/quotes/:id/payment-request', requireStaff, (req, res) => {
  const quote = store.find('quotes', (q) => q.id === req.params.id && !q.deleted_at);
  if (!quote) return res.status(404).json({ ok: false, error: 'Quote not found.' });
  if (!['customer_approved','converted_to_payment_request'].includes(String(quote.status || ''))) return res.status(409).json({ ok: false, error: 'Customer approval is required before converting this quote to a payment request.', quote });
  const payment = createPaymentRequestFromQuote(store, quote, req.staff);
  const c = quote.case_id ? store.find('cases', (item) => item.id === quote.case_id && !item.deleted_at) : null;
  if (c) store.update('cases', c.id, { payment_status: payment.status, payment_request_id: payment.id, selected_tier: quote.product_type, status: 'payment_requested_after_quote_approval' });
  const msg = createSafeMessageEvent(store, { caseData: c || { id: quote.case_id, email: quote.email }, templateKey: 'payment_request', payload: { quote_id: quote.id, payment_id: payment.id }, actor: req.staff, status: 'queued_manual_send' });
  store.addEvent('staff_payment_request_created_from_quote', { quote_id: quote.id, payment_id: payment.id, case_id: quote.case_id }, req);
  res.json({ ok: true, version: APP_VERSION, payment, queued_message: msg, payment_summary: buildCasePaymentSummary(store, quote.case_id) });
});

app.post('/api/staff/transactional-messages', requireStaff, (req, res) => {
  const caseId = safeDisplay((req.body || {}).case_id || '', 120);
  const c = caseId ? store.find('cases', (item) => item.id === caseId && !item.deleted_at) : {};
  const msg = createSafeMessageEvent(store, { caseData: c || {}, templateKey: (req.body || {}).template_key || 'quote_ready', target: { email: (req.body || {}).email || (c && c.email) || '' }, payload: req.body || {}, actor: req.staff, status: (req.body || {}).status || 'queued_manual_send' });
  store.addEvent('staff_transactional_message_recorded', { message_id: msg.id, case_id: msg.case_id, template_key: msg.template_key, status: msg.status }, req);
  res.json({ ok: true, version: APP_VERSION, message: msg, policy: PAYMENT_QUOTE_EMAIL_POLICY });
});


app.get('/api/staff/professional-session-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: buildSessionBoard(store) });
});

app.get('/api/staff/professional-room/:caseId', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.caseId && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const room = buildProfessionalRoom(c, { requestedLevel: req.query.level || c.professional_session_level || '', customerRequestedProfessional: c.customer_requested_professional });
  store.addEvent('professional_room_viewed', { case_id: c.id, room_status: room.roomStatus, requested_level: req.query.level || c.professional_session_level || '' }, req);
  res.json({ ok: true, version: APP_VERSION, room });
});


app.post('/api/staff/professional-session-requests/:id/appointment-message', requireStaff, (req, res) => {
  const request = store.find('professional_session_requests', (r) => r.id === req.params.id && !r.deleted_at);
  if (!request) return res.status(404).json({ ok: false, error: 'Professional session request not found.' });
  const msg = createAppointmentMessage(store, request, req.body || {}, req.staff || {});
  store.addEvent('staff_appointment_message_recorded', { request_id: request.id, message_id: msg.id, template_key: msg.template_key, status: msg.status }, req);
  res.json({ ok: true, version: APP_VERSION, message: msg, request: store.find('professional_session_requests', (r) => r.id === request.id) || request });
});

app.post('/api/staff/professional-session-requests/:id/reminder', requireStaff, (req, res) => {
  const request = store.find('professional_session_requests', (r) => r.id === req.params.id && !r.deleted_at);
  if (!request) return res.status(404).json({ ok: false, error: 'Professional session request not found.' });
  const msg = createAppointmentMessage(store, request, { ...(req.body || {}), template_key: 'appointment_reminder' }, req.staff || {});
  store.addEvent('staff_appointment_reminder_recorded', { request_id: request.id, message_id: msg.id, status: msg.status }, req);
  res.json({ ok: true, version: APP_VERSION, message: msg, request: store.find('professional_session_requests', (r) => r.id === request.id) || request });
});

app.post('/api/staff/professional-session-requests/:id/reschedule-cancel', requireStaff, (req, res) => {
  const request = store.find('professional_session_requests', (r) => r.id === req.params.id && !r.deleted_at);
  if (!request) return res.status(404).json({ ok: false, error: 'Professional session request not found.' });
  const statusPatch = safeDisplay((req.body || {}).session_status || '', 80);
  if (['reschedule_requested','cancelled','canceled','blocked','scheduled'].includes(statusPatch)) store.update('professional_session_requests', request.id, { status: statusPatch === 'canceled' ? 'cancelled' : statusPatch, scheduling_status: statusPatch, reschedule_cancel_note: safeDisplay((req.body || {}).staff_note || (req.body || {}).note || '', 1000) });
  const msg = createAppointmentMessage(store, request, { ...(req.body || {}), template_key: 'appointment_reschedule_cancel' }, req.staff || {});
  store.addEvent('staff_appointment_reschedule_cancel_recorded', { request_id: request.id, message_id: msg.id, status: statusPatch || request.status }, req);
  res.json({ ok: true, version: APP_VERSION, message: msg, request: store.find('professional_session_requests', (r) => r.id === request.id) || request });
});

app.post('/api/staff/professional-session-requests/:id/status', requireStaff, (req, res) => {
  const request = store.find('professional_session_requests', (r) => r.id === req.params.id && !r.deleted_at);
  if (!request) return res.status(404).json({ ok: false, error: 'Professional session request not found.' });
  const allowed = new Set(['requested_needs_pre_session_cleanup','requested_ready_for_staff_confirmation','quote_sent','quote_approved','scheduled','in_progress','completed','cancelled','blocked']);
  const status = allowed.has(String((req.body || {}).status || '')) ? String(req.body.status) : request.status;
  const patch = { status, staff_note: safeDisplay((req.body || {}).staff_note || '', 1200), scheduling_status: safeDisplay((req.body || {}).scheduling_status || request.scheduling_status || '', 80), quote_status: safeDisplay((req.body || {}).quote_status || request.quote_status || '', 120), updated_by: req.staff.id };
  const updated = store.update('professional_session_requests', request.id, patch);
  store.addEvent('professional_session_status_updated', { request_id: request.id, status }, req);
  res.json({ ok: true, version: APP_VERSION, request: updated });
});

app.post('/api/staff/professional-session-requests/:id/schedule', requireStaff, (req, res) => {
  const updated = updateProfessionalSessionSchedule(store, req.params.id, req.body || {}, req.staff || {});
  if (!updated) return res.status(404).json({ ok: false, error: 'Professional session request not found.' });
  const c = updated.case_id ? store.find('cases', (item) => item.id === updated.case_id && !item.deleted_at) : {};
  const readiness = buildSchedulingReadiness({ caseData: c || {}, sessionRequest: updated });
  store.addEvent('professional_session_schedule_updated', { request_id: updated.id, case_id: updated.case_id, scheduling_status: updated.scheduling_status, meeting_provider: updated.meeting_provider }, req);
  res.json({ ok: true, version: APP_VERSION, request: updated, scheduling_readiness: readiness });
});


app.get('/api/staff/cases', requireStaff, (req, res) => res.json({ ok: true, cases: store.list('cases').slice(0, Number(req.query.limit) || 200) }));

app.get('/api/staff/review-queue', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at && (String(c.status || '').includes('review') || c.payment_status === 'paid' || c.risk_level === 'high'));
  const requests = store.list('review_requests', (r) => !r.deleted_at);
  res.json({ ok: true, queue: cases.map((c) => ({ ...publicCaseSummary(c), review_plan: c.review_plan || buildReviewPlan(c), review_requests: requests.filter((r) => r.case_id === c.id) })) });
});

app.get('/api/staff/document-review-queue', requireStaff, (req, res) => {
  const cases = store.list('cases', (c) => !c.deleted_at).map((c) => {
    const plan = c.field_fill_plan || buildFieldFillPlan(c, c.documents || []);
    return { id: c.id, email: c.email, name: c.name, pathway: c.pathway, risk_level: c.risk_level, status: c.status, document_count: c.document_count || 0, client_done_uploading: Boolean(c.client_done_uploading), document_readiness_score: plan.readiness_score, missing_document_types: plan.missing_document_types, field_targets_count: plan.field_targets.length, created_at: c.created_at };
  }).sort((a, b) => Number(b.client_done_uploading) - Number(a.client_done_uploading) || (b.document_readiness_score - a.document_readiness_score));
  res.json({ ok: true, cases });
});

app.get('/api/staff/cases/:id/workpaper-binder', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const plan = buildFieldFillPlan(c, c.documents || []);
  const binder = workpaperBinderForCase(c, c.documents || []);
  store.update('cases', c.id, { field_fill_plan: plan, document_binder: binder, document_readiness_score: plan.readiness_score });
  store.addEvent('staff_workpaper_binder_viewed', { case_id: c.id, readiness_score: plan.readiness_score }, req);
  res.json({ ok: true, case: c, field_fill_plan: plan, document_binder: binder });
});

app.get('/api/staff/professionals', requireStaff, (req, res) => {
  const professionals = store.list('professionals', (p) => !p.deleted_at).map((pro) => ({
    ...professionalPublicView(pro),
    verification_plan: buildCredentialVerificationPlan(pro)
  }));
  res.json({ ok: true, roles: REVIEW_ROLES, professionals, credentialRequirementMatrix: CREDENTIAL_REQUIREMENT_MATRIX });
});

app.get('/api/staff/professional-operations-readiness', requireStaff, (req, res) => {
  const professionals = store.list('professionals', (p) => !p.deleted_at);
  const cases = store.list('cases', (c) => !c.deleted_at);
  res.json({ ok: true, version: APP_VERSION, readiness: buildProfessionalOperationsReadiness({ professionals, cases }) });
});

app.get('/api/staff/professional-operations-board', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, board: buildProfessionalOperationsBoard(store) });
});

app.get('/api/staff/professional-credential-renewal-queue', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, queue: buildCredentialRenewalQueue(store.list('professionals', (p) => !p.deleted_at)) });
});

app.get('/api/staff/professional-assignment-matrix', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, matrix: buildProfessionalAssignmentMatrix(store.list('cases', (c) => !c.deleted_at), store.list('professionals', (p) => !p.deleted_at)) });
});


app.post('/api/staff/professionals', requireStaff, (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.email) return res.status(400).json({ ok: false, error: 'Professional name and email are required.' });
  const role = REVIEW_ROLES.find((r) => r.key === body.role_key) || REVIEW_ROLES[0];
  const existing = store.find('professionals', (p) => !p.deleted_at && String(p.email || '').toLowerCase() === String(body.email || '').toLowerCase());
  if (existing) return res.json({ ok: true, professional: professionalPublicView(existing) });
  const proPayload = {
    id: `pro_${uuidv4()}`,
    name: safeDisplay(body.name, 160),
    email: safeDisplay(body.email, 180).toLowerCase(),
    role_key: role.key,
    role_label: role.label,
    credentials: safeDisplay(body.credentials || '', 240),
    status: safeDisplay(body.status || 'pending_verification', 80),
    can_sign_returns: Boolean(body.can_sign_returns === true || body.can_sign_returns === 'true' || role.canSignReturn),
    can_handle_notices: Boolean(body.can_handle_notices === true || body.can_handle_notices === 'true' || ['ea','cpa','tax_attorney','ptin_preparer'].includes(role.key)),
    can_handle_tax_debt: Boolean(body.can_handle_tax_debt === true || body.can_handle_tax_debt === 'true' || ['ea','cpa','tax_attorney'].includes(role.key)),
    ptin_last4: safeDisplay(body.ptin_last4 || '', 4),
    ptin_status: safeDisplay(body.ptin_status || 'not_recorded', 80),
    ptin_expires_at: safeDisplay(body.ptin_expires_at || '', 40),
    ny_tprin: safeDisplay(body.ny_tprin || '', 80),
    ny_preparer_registration_status: safeDisplay(body.ny_preparer_registration_status || 'not_recorded', 80),
    ny_tprin_expires_at: safeDisplay(body.ny_tprin_expires_at || '', 40),
    license_jurisdiction: safeDisplay(body.license_jurisdiction || '', 80),
    license_number: safeDisplay(body.license_number || '', 120),
    license_expires_at: safeDisplay(body.license_expires_at || '', 40),
    ea_number: safeDisplay(body.ea_number || '', 120),
    ea_expires_at: safeDisplay(body.ea_expires_at || '', 40),
    identity_verified: Boolean(body.identity_verified),
    background_review_status: safeDisplay(body.background_review_status || 'not_started', 80),
    credential_status: safeDisplay(body.credential_status || 'not_started', 80),
    engagement_scope: safeDisplay(body.engagement_scope || '', 1200),
    notes: safeDisplay(body.notes || '', 1200),
    created_by: req.staff.id
  };
  const enriched = professionalCredentialProfile(proPayload, req.staff || req.user || {});
  proPayload.compliance_score = enriched.compliance_score;
  proPayload.verification_plan = enriched.verification_plan;
  proPayload.client_disclosure = enriched.client_disclosure || proPayload.client_disclosure || '';
  const pro = store.insert('professionals', proPayload);
  store.addEvent('professional_created', { professional_id: pro.id, role_key: pro.role_key, compliance_score: pro.compliance_score }, req);
  res.json({ ok: true, professional: { ...professionalPublicView(pro), verification_plan: buildCredentialVerificationPlan(pro) }, compliance_score: pro.compliance_score, requirements: PREPARER_COMPLIANCE_REQUIREMENTS[pro.role_key] || [] });
});

app.post('/api/staff/professionals/:id/verify', requireStaff, (req, res) => {
  const pro = store.find('professionals', (p) => p.id === req.params.id && !p.deleted_at);
  if (!pro) return res.status(404).json({ ok: false, error: 'Professional not found.' });
  const body = req.body || {};
  const patch = {
    status: safeDisplay(body.status || pro.status || 'active', 80),
    credential_status: safeDisplay(body.credential_status || pro.credential_status || 'verified_by_staff', 80),
    ptin_last4: safeDisplay(body.ptin_last4 || pro.ptin_last4 || '', 4),
    ptin_status: safeDisplay(body.ptin_status || pro.ptin_status || 'recorded_if_required', 80),
    ptin_expires_at: safeDisplay(body.ptin_expires_at || pro.ptin_expires_at || '', 40),
    ny_tprin: safeDisplay(body.ny_tprin || pro.ny_tprin || '', 80),
    ny_preparer_registration_status: safeDisplay(body.ny_preparer_registration_status || pro.ny_preparer_registration_status || 'checked_if_required', 80),
    ny_tprin_expires_at: safeDisplay(body.ny_tprin_expires_at || pro.ny_tprin_expires_at || '', 40),
    license_jurisdiction: safeDisplay(body.license_jurisdiction || pro.license_jurisdiction || '', 80),
    license_number: safeDisplay(body.license_number || pro.license_number || '', 120),
    license_expires_at: safeDisplay(body.license_expires_at || pro.license_expires_at || '', 40),
    ea_number: safeDisplay(body.ea_number || pro.ea_number || '', 120),
    ea_expires_at: safeDisplay(body.ea_expires_at || pro.ea_expires_at || '', 40),
    identity_verified: body.identity_verified !== undefined ? Boolean(body.identity_verified) : Boolean(pro.identity_verified),
    background_review_status: safeDisplay(body.background_review_status || pro.background_review_status || 'reviewed', 80),
    engagement_scope: safeDisplay(body.engagement_scope || pro.engagement_scope || '', 1200),
    verified_by: req.staff.id,
    verified_at: new Date().toISOString()
  };
  const enrichedPatch = professionalCredentialProfile({ ...pro, ...patch }, req.staff || req.user || {});
  patch.compliance_score = enrichedPatch.compliance_score;
  patch.verification_plan = enrichedPatch.verification_plan;
  patch.client_disclosure = enrichedPatch.client_disclosure || pro.client_disclosure || '';
  const updated = store.update('professionals', pro.id, patch);
  store.addEvent('professional_verified_or_updated', { professional_id: pro.id, status: patch.status, compliance_score: patch.compliance_score, approved_for_assignment: patch.verification_plan.approved_for_assignment }, req);
  res.json({ ok: true, professional: { ...professionalPublicView(updated), verification_plan: buildCredentialVerificationPlan(updated) }, compliance_score: patch.compliance_score, requirements: PREPARER_COMPLIANCE_REQUIREMENTS[updated.role_key] || [] });
});

app.post('/api/staff/professionals/:id/credential-profile', requireStaff, (req, res) => {
  const pro = store.find('professionals', (p) => p.id === req.params.id && !p.deleted_at);
  if (!pro) return res.status(404).json({ ok: false, error: 'Professional not found.' });
  const profile = professionalCredentialProfile({ ...pro, ...(req.body || {}) }, req.staff || req.user || {});
  const updated = store.update('professionals', pro.id, profile);
  store.addEvent('professional_credential_profile_updated', { professional_id: pro.id, role_key: updated.role_key, compliance_score: updated.compliance_score, approved_for_assignment: updated.verification_plan && updated.verification_plan.approved_for_assignment }, req);
  res.json({ ok: true, version: APP_VERSION, professional: { ...professionalPublicView(updated), verification_plan: buildCredentialVerificationPlan(updated) } });
});

app.get('/api/staff/professionals/:id/verification-plan', requireStaff, (req, res) => {
  const pro = store.find('professionals', (p) => p.id === req.params.id && !p.deleted_at);
  if (!pro) return res.status(404).json({ ok: false, error: 'Professional not found.' });
  res.json({ ok: true, version: APP_VERSION, professional: professionalPublicView(pro), verification_plan: buildCredentialVerificationPlan(pro), requirements: PREPARER_COMPLIANCE_REQUIREMENTS[pro.role_key] || [] });
});

app.get('/api/staff/cases/:id/reviewer-recommendation', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  res.json({ ok: true, version: APP_VERSION, recommendation: recommendCaseReviewer(c, store.list('professionals', (p) => !p.deleted_at)) });
});

app.post('/api/staff/cases/:id/assign-reviewer', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const pro = store.find('professionals', (p) => !p.deleted_at && p.id === (req.body || {}).professional_id);
  if (!pro) return res.status(404).json({ ok: false, error: 'Professional not found.' });
  const verificationPlan = buildCredentialVerificationPlan(pro);
  if (!verificationPlan.approved_for_assignment && (req.body || {}).override_assignment_gate !== true) {
    return res.status(409).json({ ok: false, error: 'Professional credential/assignment gate is not complete.', verification_plan: verificationPlan });
  }
  const recommendation = recommendCaseReviewer(c, store.list('professionals', (p) => !p.deleted_at));
  const updated = store.update('cases', c.id, { assigned_professional_id: pro.id, assigned_professional_name: pro.name, assigned_professional_role: pro.role_label || pro.role_key, assigned_professional_role_key: pro.role_key, assigned_professional_verification_snapshot: verificationPlan, reviewer_assignment_recommendation: recommendation, status: 'assigned_for_professional_review', assigned_at: new Date().toISOString(), assigned_by: req.staff.id });
  store.addEvent('case_assigned_to_professional', { case_id: c.id, professional_id: pro.id, professional_role: pro.role_key, approved_for_assignment: verificationPlan.approved_for_assignment }, req);
  res.json({ ok: true, case: updated, professional: { ...professionalPublicView(pro), verification_plan: verificationPlan }, recommendation });
});

app.post('/api/staff/cases/:id/professional-signoff', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const pro = store.find('professionals', (p) => !p.deleted_at && p.id === ((req.body || {}).professional_id || c.assigned_professional_id));
  if (!pro) return res.status(404).json({ ok: false, error: 'Professional not found or not assigned.' });
  const signoff = createProfessionalSignoff(store, c, pro, req.body || {}, req.staff || req.user || {});
  const updated = store.find('cases', (item) => item.id === c.id && !item.deleted_at) || c;
  store.addEvent('professional_signoff_recorded', { case_id: c.id, professional_id: pro.id, signoff_type: signoff.signoff_type, final_release_allowed: signoff.final_release_allowed }, req);
  res.json({ ok: true, version: APP_VERSION, case: updated, signoff, disclosure: buildClientReviewerDisclosure(updated, pro, store.list('professional_signoffs', (s) => s.case_id === c.id && !s.deleted_at)) });
});

app.get('/api/staff/cases/:id/reviewer-disclosure', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const pro = c.assigned_professional_id ? store.find('professionals', (p) => p.id === c.assigned_professional_id && !p.deleted_at) : null;
  const signoffs = store.list('professional_signoffs', (s) => s.case_id === c.id && !s.deleted_at);
  res.json({ ok: true, version: APP_VERSION, disclosure: buildClientReviewerDisclosure(c, pro, signoffs) });
});

app.post('/api/staff/cases/:id/review-note', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const note = store.insert('review_notes', {
    id: `note_${uuidv4()}`,
    case_id: c.id,
    author_id: req.staff.id,
    author_role: req.staff.role || 'staff',
    note_type: safeDisplay((req.body || {}).note_type || 'review_note', 80),
    body: safeDisplay((req.body || {}).body || '', 3000),
    visible_to_client: (req.body || {}).visible_to_client !== false,
    requires_professional_signoff: Boolean((req.body || {}).requires_professional_signoff),
    professional_signoff_id: safeDisplay((req.body || {}).professional_signoff_id || '', 120)
  });
  const updated = store.update('cases', c.id, { status: safeDisplay((req.body || {}).case_status || c.status || 'under_human_tax_review', 80), last_review_note_at: new Date().toISOString() });
  store.addEvent('review_note_created', { case_id: c.id, note_id: note.id, visible_to_client: note.visible_to_client }, req);
  res.json({ ok: true, note, case: updated });
});

app.get('/api/staff/cases/:id/compliance-checklist', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const pro = c.assigned_professional_id ? store.find('professionals', (p) => p.id === c.assigned_professional_id && !p.deleted_at) : null;
  const checklist = checklistForCase(c);
  const gate = releaseGateStatus({ taxCase: c, checklistItems: checklist, professional: pro });
  res.json({ ok: true, case_id: c.id, checklist, completed_keys: c.compliance_completed_keys || [], release_gate: gate, assigned_professional: pro ? professionalPublicView(pro) : null });
});

app.post('/api/staff/cases/:id/compliance-checklist', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const incoming = Array.isArray((req.body || {}).completed_keys) ? req.body.completed_keys.map(String) : [];
  const current = new Set((c.compliance_completed_keys || []).map(String));
  for (const key of incoming) current.add(key);
  const checklistRecord = store.insert('compliance_checklists', { id: `chk_${uuidv4()}`, case_id: c.id, completed_keys: Array.from(current), staff_note: safeDisplay((req.body || {}).staff_note || '', 1200), updated_by: req.staff.id });
  const updated = store.update('cases', c.id, { compliance_completed_keys: Array.from(current), last_compliance_checklist_id: checklistRecord.id, compliance_updated_at: new Date().toISOString() });
  store.addEvent('case_compliance_checklist_updated', { case_id: c.id, completed_count: current.size }, req);
  res.json({ ok: true, case: updated, checklist_record: checklistRecord, release_gate: releaseGateStatus({ taxCase: updated, checklistItems: checklistForCase(updated), professional: updated.assigned_professional_id ? store.find('professionals', (p) => p.id === updated.assigned_professional_id) : null }) });
});

app.post('/api/cases/:id/client-approval', requireUser, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c || (c.user_id && c.user_id !== req.user.id && !isStaff(req.user))) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const approval = store.insert('client_approvals', { id: `appr_${uuidv4()}`, case_id: c.id, user_id: req.user.id, approval_type: safeDisplay((req.body || {}).approval_type || 'facts_and_release_review', 80), client_statement: safeDisplay((req.body || {}).client_statement || 'I reviewed the information and understand no tax result is guaranteed.', 1500), no_guarantee_acknowledged: Boolean((req.body || {}).no_guarantee_acknowledged !== false), ip_hash: hashForAudit(String(req.headers['x-forwarded-for'] || req.ip || '').split(',')[0].trim()) });
  const completed = new Set((c.compliance_completed_keys || []).map(String));
  completed.add('client_approval_captured');
  completed.add('no_guarantee_acknowledged');
  const updated = store.update('cases', c.id, { client_final_approval_at: new Date().toISOString(), client_approval_id: approval.id, compliance_completed_keys: Array.from(completed) });
  store.addEvent('client_approval_recorded', { case_id: c.id, approval_id: approval.id }, req);
  res.json({ ok: true, case: publicCaseSummary(updated), approval });
});

app.post('/api/staff/cases/:id/release-to-client', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const assignedPro = c.assigned_professional_id ? store.find('professionals', (p) => p.id === c.assigned_professional_id && !p.deleted_at) : null;
  const gate = releaseGateStatus({ taxCase: c, checklistItems: checklistForCase(c), professional: assignedPro });
  if (!gate.releasable && (req.body || {}).override_release_gate !== true) return res.status(409).json({ ok: false, error: 'Release gate is not complete.', release_gate: gate });
  const release = store.insert('release_events', {
    id: `rel_${uuidv4()}`,
    case_id: c.id,
    released_by: req.staff.id,
    release_type: safeDisplay((req.body || {}).release_type || 'review_summary', 80),
    payment_verified: Boolean(c.payment_status === 'paid' || (req.body || {}).payment_verified === true),
    professional_reviewed: Boolean(c.assigned_professional_id || (req.body || {}).professional_reviewed === true),
    release_note: safeDisplay((req.body || {}).release_note || 'Review summary released to client dashboard.', 1500),
    compliance_notice: 'Client must confirm facts and use a qualified preparer/professional before filing, signing, or responding where required.'
  });
  const updated = store.update('cases', c.id, { status: 'released_to_client', release_status: 'released_to_client', released_at: new Date().toISOString(), released_by: req.staff.id });
  store.addEvent('case_released_to_client', { case_id: c.id, release_id: release.id }, req);
  res.json({ ok: true, case: updated, release, release_gate: gate });
});
app.post('/api/staff/cases/:id/status', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const patch = { status: safeDisplay(req.body.status || c.status || 'staff_review', 80), staff_note: safeDisplay(req.body.staff_note || c.staff_note || '', 2000), staff_updated_by: req.staff.id, staff_updated_at: new Date().toISOString() };
  let updated = store.update('cases', c.id, patch);
  updated = store.update('cases', c.id, { customer_status_copy: buildCustomerStatusCopy(updated || c) }) || updated;
  store.addEvent('staff_case_status_updated', { case_id: c.id, status: patch.status }, req);
  res.json({ ok: true, case: updated });
});

app.post('/api/staff/cases/:id/mock-payment', requireStaff, (req, res) => {
  const c = store.find('cases', (item) => item.id === req.params.id && !item.deleted_at);
  if (!c) return res.status(404).json({ ok: false, error: 'Case not found.' });
  const product = commercialTerms.normalizeServiceKey(safeDisplay(req.body.product_type || c.selected_tier || 'tax_debt_ea_review', 80));
  const tier = pricingTierForProduct(product);
  if (!tier) return res.status(400).json({ ok: false, error: 'Unknown product tier.' });
  const payment = store.insert('payments', { id: `pay_${uuidv4()}`, case_id: c.id, email: c.email, product_type: product, amount_total_cents: tier.publicPriceCents, status: 'paid', referral_code: c.referral_code || '', staff_created: true });
  const reward = createReferralRewardForPayment(payment);
  const updated = store.update('cases', c.id, { payment_status: 'paid', selected_tier: product, paid_at: new Date().toISOString() });
  store.addEvent('staff_mock_payment_recorded', { case_id: c.id, product_type: product, reward_created: Boolean(reward) }, req);
  res.json({ ok: true, payment, reward, case: updated });
});

app.get('/api/staff/referral-attribution-verifier', requireStaff, (req, res) => {
  const code = normalizeReferralCode(req.query.code || '');
  const scans = store.list('qr_scans', (q) => !code || normalizeReferralCode(q.referrer_code) === code);
  const users = store.list('users', (u) => !code || normalizeReferralCode(u.referral_code) === code || normalizeReferralCode(u.referred_by_code) === code);
  const cases = store.list('cases', (c) => !code || normalizeReferralCode(c.referral_code) === code || normalizeReferralCode(c.helper_code) === code);
  const rewards = store.list('referral_rewards', (r) => !code || normalizeReferralCode(r.referrer_code) === code);
  res.json({ ok: true, code, chain: [{ step: 'tracked_qr_or_flyer_scan', count: scans.length }, { step: 'signup_referral_lock', count: users.filter((u) => normalizeReferralCode(u.referred_by_code) === code).length }, { step: 'case_referral_lock', count: cases.length }, { step: 'reward_ledger', count: rewards.length }], scans: scans.slice(0, 25), users: users.slice(0, 25).map(publicUser), cases: cases.slice(0, 25), rewards: rewards.slice(0, 25), protection: 'Original referral code is locked at signup/case creation and carried into payment/reward review.' });
});

app.get('/api/staff/referral-reward-ledger', requireStaff, (req, res) => {
  const rewards = store.list('referral_rewards', (r) => !r.deleted_at);
  res.json({ ok: true, summary: summarizeRewards(rewards), rewards });
});

app.post('/api/staff/referral-rewards/:id/status', requireStaff, (req, res) => {
  const reward = store.find('referral_rewards', (r) => r.id === req.params.id && !r.deleted_at);
  if (!reward) return res.status(404).json({ ok: false, error: 'Reward not found.' });
  const allowed = new Set(['pending','approved','paid','held','denied','reversed','needs_review']);
  const status = allowed.has(String(req.body.status || '')) ? req.body.status : 'pending';
  const updated = store.update('referral_rewards', reward.id, { status, staff_note: safeDisplay(req.body.staff_note || '', 1200), reviewed_by: req.staff.id, reviewed_at: new Date().toISOString() });
  store.addEvent('referral_reward_status_updated', { reward_id: reward.id, status }, req);
  res.json({ ok: true, reward: updated });
});

app.post('/api/admin/users/:id/role', adminGuard, (req, res) => {
  const user = store.find('users', (u) => u.id === req.params.id && !u.deleted_at);
  if (!user) return res.status(404).json({ ok: false, error: 'User not found.' });
  const allowedRoles = new Set(Object.keys(ROLE_PERMISSIONS));
  const role = String((req.body || {}).role || user.role || 'client').toLowerCase();
  if (!allowedRoles.has(role)) return res.status(400).json({ ok: false, error: 'Unknown role.' });
  const updated = store.update('users', user.id, { role, staff_status: safeDisplay((req.body || {}).staff_status || (role === 'client' ? '' : 'active'), 80) });
  store.addEvent('admin_user_role_updated', { user_id: user.id, role }, req);
  res.json({ ok: true, user: publicUser(updated) });
});

app.post('/api/staff/invites', requireStaff, (req, res) => {
  if (!hasPermission(req.staff || req.user, 'case:assign') && !['admin','owner'].includes(String((req.staff || req.user || {}).role || '').toLowerCase())) return res.status(403).json({ ok: false, error: 'Staff invite permission required.' });
  const email = safeDisplay((req.body || {}).email || '', 180).toLowerCase();
  const role = String((req.body || {}).role || 'staff').toLowerCase();
  if (!email || !email.includes('@')) return res.status(400).json({ ok: false, error: 'Valid email required.' });
  const token = store.createTokenRecord('staff_invites', { email, role, invited_by: (req.staff || req.user).id, purpose: 'staff_invite' }, 7 * 24 * 60);
  store.addEvent('staff_invite_created', { email_hash: hashForAudit(email), role }, req);
  res.json({ ok: true, email, role, expires_at: token.record.expires_at, dev_invite_token: process.env.NODE_ENV === 'production' ? undefined : token.rawToken });
});

app.get('/api/staff/export/:type', requireStaff, (req, res) => {
  const type = req.params.type;
  const rows = [];
  if (type === 'cases') rows.push(['id','email','pathway','risk_level','status','referral_code','payment_status','created_at'], ...store.list('cases').map((c) => [c.id,c.email,c.pathway,c.risk_level,c.status,c.referral_code,c.payment_status || '',c.created_at]));
  else if (type === 'referrals') rows.push(['code','email','name','organization','status','created_at'], ...store.list('referrals').map((r) => [r.code,r.email,r.partner_name,r.organization,r.status,r.created_at]));
  else if (type === 'rewards') rows.push(['id','referrer_code','referred_email','case_id','product_type','status','reward_amount_cents','created_at'], ...store.list('referral_rewards').map((r) => [r.id,r.referrer_code,r.referred_email,r.case_id,r.product_type,r.status,r.reward_amount_cents,r.created_at]));
  else if (type === 'review-queue') rows.push(['id','email','pathway','risk_level','status','assigned_professional_id','review_recommended_product','release_status','created_at'], ...store.list('cases').map((c) => [c.id,c.email,c.pathway,c.risk_level,c.status,c.assigned_professional_id || '',c.review_recommended_product || '',c.release_status || '',c.created_at]));
  else if (type === 'professionals') rows.push(['id','name','email','role_key','credentials','status','created_at'], ...store.list('professionals').map((pro) => [pro.id,pro.name,pro.email,pro.role_key,pro.credentials,pro.status,pro.created_at]));
  else if (type === 'tasks') rows.push(['id','case_id','lane','label','status','priority','assigned_to','created_at'], ...store.list('tasks').map((t) => [t.id,t.case_id,t.lane,t.label,t.status,t.priority,t.assigned_to || '',t.created_at]));
  else return res.status(404).json({ ok: false, error: 'Unknown export type.' });
  const csv = rows.map((row) => row.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="justice-tax-solutions-${type}.csv"`);
  res.send(csv);
});

app.get('/dashboard.html', (req, res, next) => next());
app.get('/start.html', (req, res) => res.redirect(302, '/#start'));


// v0.1.68 IRS Tax Debt Resolution Form Engine — controlled Phase 1.
app.get('/api/tax/irs-resolution/form-library', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, engine_version: IRS_RESOLUTION_ENGINE_VERSION, library: buildIrsResolutionLibrarySummary() });
});

app.get('/api/tax/irs-resolution/questionnaire', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, questionnaire: IRS_RESOLUTION_QUESTIONNAIRE, safety: 'Guided screening only; no IRS approval, filing, settlement, or eligibility result is guaranteed.' });
});

app.post('/api/tax/irs-resolution/recommendation', (req, res) => {
  const recommendation = recommendResolutionPath((req.body || {}).answers || req.body || {});
  store.addEvent('irs_resolution_form_recommendation_generated', { lanes: recommendation.lanes, forms: recommendation.recommendedForms.map((f) => f.formNumber), required_review: recommendation.requiredReview }, req);
  res.json({ ok: true, version: APP_VERSION, recommendation });
});

app.post('/api/staff/irs-resolution/mapping-record', requireStaff, (req, res) => {
  const mapping = createIrsResolutionMappingRecord(req.body || {});
  const record = store.insert('official_form_mapping_records', { id: `map_${uuidv4()}`, ...mapping, created_by: (req.staff || req.user || {}).id || null });
  store.addEvent('irs_resolution_mapping_record_created', { form_number: record.formNumber, question_id: record.questionId, status: record.status }, req);
  res.json({ ok: true, version: APP_VERSION, mapping: record });
});

app.get('/api/staff/irs-resolution/forms/:formNumber/qa-checklist', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checklist: buildIrsResolutionQaChecklist(req.params.formNumber) });
});

// v0.1.69 operational, security, mapping, review and paid-use gates.
app.get('/api/tax/official-forms/field-inventory', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, release_engine_version: OFFICIAL_RELEASE_VERSION, inventory: summarizeFieldInventory() });
});

app.get('/api/staff/official-forms/release-checks', requireStaff, (req, res) => {
  res.json({ ok: true, version: APP_VERSION, checks: OFFICIAL_RELEASE_CHECKS, policy: 'Every check is required for each language/revision before a form can be sold as controlled print-ready official output.' });
});

app.post('/api/staff/official-forms/release-gate', requireStaff, (req, res) => {
  const gate = normalizeGateRecord(req.body || {});
  if (!gate.formNumber) return res.status(400).json({ ok: false, error: 'formNumber is required.' });
  const security = buildProductionSecurityReadiness({ store, env: process.env });
  const evaluation = evaluateFormRelease(gate, security);
  const record = store.insert('official_form_release_gates', { id: `ofrg_${uuidv4()}`, ...gate, evaluation, created_by: (req.staff || req.user || {}).id || null });
  store.addEvent('official_form_release_gate_recorded', { form_number: gate.formNumber, language: gate.language, paid_controlled_use_allowed: evaluation.paidControlledUseAllowed, missing_check_count: evaluation.missingChecks.length }, req);
  res.json({ ok: true, version: APP_VERSION, gate: record, evaluation });
});

app.get('/api/staff/official-forms/:formNumber/release-status', requireStaff, (req, res) => {
  const formNumber = String(req.params.formNumber || '').trim();
  const records = store.list('official_form_release_gates', (r) => String(r.formNumber) === formNumber);
  const latest = records[0] || { formNumber, checks: {}, mappingCoveragePercent: 0 };
  const security = buildProductionSecurityReadiness({ store, env: process.env });
  res.json({ ok: true, version: APP_VERSION, latest, evaluation: evaluateFormRelease(latest, security), security });
});

app.post('/api/staff/official-forms/paid-pilot-case', requireStaff, (req, res) => {
  const formNumber = String((req.body || {}).formNumber || '').trim();
  if (!formNumber) return res.status(400).json({ ok: false, error: 'formNumber is required.' });
  const latest = store.list('official_form_release_gates', (r) => String(r.formNumber) === formNumber)[0] || { formNumber, checks: {}, mappingCoveragePercent: 0 };
  const security = buildProductionSecurityReadiness({ store, env: process.env });
  const evaluation = evaluateFormRelease(latest, security);
  const pilot = buildPaidPilotCase(req.body || {}, evaluation);
  const record = store.insert('official_form_paid_pilot_cases', pilot);
  store.addEvent('official_form_paid_pilot_case_created', { form_number: formNumber, release_status: record.releaseStatus, quoted_amount_cents: record.quotedAmountCents }, req);
  res.status(evaluation.paidControlledUseAllowed ? 201 : 409).json({ ok: evaluation.paidControlledUseAllowed, version: APP_VERSION, pilot: record, evaluation });
});


// v0.1.70 production operational evidence and form-approval control center.
app.get('/api/staff/production-operational-gates', requireStaff, (req, res) => {
  const records = store.list('production_operational_evidence');
  res.json({ ok:true, version:APP_VERSION, gate_version:OPERATIONAL_GATE_VERSION, controls:EXTERNAL_CONTROLS, evaluation:evaluateOperationalLaunch({records,env:process.env}) });
});
app.post('/api/admin/production-operational-gates/evidence', adminGuard, (req, res) => {
  const evidence=normalizeOperationalEvidence(req.body||{});
  if(!EXTERNAL_CONTROLS.some(c=>c.key===evidence.controlKey)) return res.status(400).json({ok:false,error:'Unknown controlKey.'});
  if(evidence.status==='complete' && (!evidence.evidenceReference || !evidence.approvedBy)) return res.status(400).json({ok:false,error:'Completed controls require evidenceReference and approvedBy.'});
  const record=store.insert('production_operational_evidence',{id:`poe_${uuidv4()}`,...evidence,created_by:(req.staff||req.user||{}).id||null});
  store.addEvent('production_operational_evidence_recorded',{control_key:record.controlKey,status:record.status},req);
  res.json({ok:true,version:APP_VERSION,evidence:record,evaluation:evaluateOperationalLaunch({records:store.list('production_operational_evidence'),env:process.env})});
});
app.get('/api/staff/official-forms/semantic-mapping-summary', requireStaff, (req,res)=>res.json({ok:true,version:APP_VERSION,summary:buildSemanticMappingSummary()}));
app.get('/api/staff/official-forms/sample-visual-qa-summary', requireStaff, (req,res)=>res.json({ok:true,version:APP_VERSION,summary:buildSampleQaSummary()}));


// v0.1.72 IRS Individual Income Tax Form Engine and first controlled filing lane.
app.get('/api/tax/individual-forms/library', (req,res)=>res.json({ok:true,version:APP_VERSION,engine_version:INDIVIDUAL_ENGINE_VERSION,library:buildIndividualTaxFormSummary()}));
app.get('/api/tax/individual-forms/questionnaire', (req,res)=>res.json({ok:true,version:APP_VERSION,questionnaire:INDIVIDUAL_TAX_QUESTIONS,safety:'Guided screening only; filing, refund, acceptance, and tax outcomes are not guaranteed.'}));
app.post('/api/tax/individual-forms/recommendation', (req,res)=>{const recommendation=recommendIndividualTaxForms((req.body||{}).answers||req.body||{}); store.addEvent('individual_tax_form_recommendation_generated',{forms:recommendation.recommendedForms.map(f=>f.formNumber)},req); res.json({ok:true,version:APP_VERSION,recommendation});});
app.get('/api/staff/individual-forms/field-inventory', requireStaff, (req,res)=>{const file=path.join(__dirname,'assets','official-forms','irs-individual-income-tax','field-inventory.json'); res.json({ok:true,version:APP_VERSION,inventory:JSON.parse(fs.readFileSync(file,'utf8'))});});
app.get('/api/staff/individual-forms/semantic-mapping-summary', requireStaff, (req,res)=>{const file=path.join(__dirname,'assets','official-forms','irs-individual-income-tax','semantic-mapping.json'); const data=JSON.parse(fs.readFileSync(file,'utf8')); res.json({ok:true,version:APP_VERSION,summary:{documents:data.forms.length,mappedFields:data.forms.reduce((n,x)=>n+x.fieldCount,0),humanVerified:data.forms.filter(x=>x.humanVerified).length}});});
app.get('/api/staff/individual-forms/sample-visual-qa-summary', requireStaff, (req,res)=>{const file=path.join(__dirname,'assets','official-forms','irs-individual-income-tax','qa','sample-visual-qa.json'); const data=JSON.parse(fs.readFileSync(file,'utf8')); res.json({ok:true,version:APP_VERSION,summary:{records:data.records.length,samplesGenerated:data.records.filter(x=>x.sampleGenerationStatus==='generated').length,pageRenderPassed:data.records.filter(x=>x.pageRenderPassed).length,humanApproved:data.records.filter(x=>x.humanVisualQaApproved).length}});});

app.get('/api/tax/credits-dependents/form-library', (req,res)=>res.json({ok:true,version:APP_VERSION,engine_version:CREDITS_DEPENDENTS_VERSION,library:buildCreditsDependentsLibrary()}));
app.get('/api/tax/credits-dependents/questionnaire', (req,res)=>res.json({ok:true,version:APP_VERSION,questionnaire:CREDITS_DEPENDENTS_QUESTIONS,safety:'Routing and organization only; credit eligibility, refund, filing, and IRS acceptance are not guaranteed.'}));
app.post('/api/tax/credits-dependents/recommendation', (req,res)=>{const recommendation=recommendCreditsDependentsForms((req.body||{}).answers||req.body||{}); store.addEvent('credits_dependents_recommendation_generated',{customer_forms:recommendation.customerForms.map(f=>f.formNumber),internal_forms:recommendation.internalComplianceForms.map(f=>f.formNumber)},req); res.json({ok:true,version:APP_VERSION,recommendation});});
app.get('/api/tax/credits-dependents/forms/:formNumber/organizer', (req,res)=>{try{return res.json({ok:true,version:APP_VERSION,organizer:buildCreditsDependentsOrganizer(req.params.formNumber)});}catch(error){return res.status(404).json({ok:false,error:error.message});}});
app.get('/api/tax/credits-dependents/readiness', (req,res)=>res.json({ok:true,version:APP_VERSION,readiness:buildCreditsDependentsReadiness()}));
app.get('/api/tax/forms/schedule-eic/policy', (req,res)=>res.json({ok:true,version:APP_VERSION,source:CREDITS_DEPENDENTS_SOURCES['SCHEDULE-EIC'],policy:CREDITS_DEPENDENTS_POLICIES['SCHEDULE-EIC']}));
app.get('/api/tax/forms/schedule-eic/field-map', (req,res)=>res.json({ok:true,version:APP_VERSION,field_map:eicFieldMapReport()}));
app.post('/api/tax/forms/schedule-eic/completion-plan', (req,res)=>res.json({ok:true,version:APP_VERSION,plan:buildEicCompletionPlan((req.body||{}).answers||req.body||{})}));
app.post('/api/staff/tax/forms/schedule-eic/draft-pdf', requireStaff, async (req,res)=>{try{const pdf=await createEicDraftPdfBuffer((req.body||{}).answers||req.body||{}); res.setHeader('Content-Type','application/pdf'); res.setHeader('Content-Disposition','attachment; filename="schedule-eic-2025-controlled-sample.pdf"'); return res.send(pdf);}catch(error){return res.status(422).json({ok:false,error:error.message});}});
app.get('/api/tax/forms/8880/policy', (req,res)=>res.json({ok:true,version:APP_VERSION,source:CREDITS_DEPENDENTS_SOURCES['8880'],policy:CREDITS_DEPENDENTS_POLICIES['8880']}));
app.get('/api/tax/forms/8880/field-map', (req,res)=>res.json({ok:true,version:APP_VERSION,field_map:form8880FieldMapReport()}));
app.post('/api/tax/forms/8880/calculation', (req,res)=>res.json({ok:true,version:APP_VERSION,result:calculate8880((req.body||{}).answers||req.body||{})}));
app.post('/api/tax/forms/8880/completion-plan', (req,res)=>res.json({ok:true,version:APP_VERSION,plan:build8880CompletionPlan((req.body||{}).answers||req.body||{})}));
app.post('/api/staff/tax/forms/8880/draft-pdf', requireStaff, async (req,res)=>{try{const pdf=await create8880DraftPdfBuffer((req.body||{}).answers||req.body||{}); res.setHeader('Content-Type','application/pdf'); res.setHeader('Content-Disposition','attachment; filename="form-8880-2025-controlled-sample.pdf"'); return res.send(pdf);}catch(error){return res.status(422).json({ok:false,error:error.message});}});

// v0.1.72 narrow, fail-closed 2025 Form 1040 Simple W-2 controlled pilot.
function simple1040Evidence() {
  const file=path.join(__dirname,'assets','official-forms','irs-individual-income-tax','qa','1040-simple-w2-controlled-pilot.json');
  if(!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file,'utf8')); } catch (_error) { return {}; }
}
app.get('/api/tax/forms/1040-simple-w2/policy', (req,res)=>res.json({ok:true,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,source:SIMPLE_1040_SOURCE,policy:SIMPLE_1040_POLICY}));
app.get('/api/tax/forms/1040-simple-w2/questionnaire', (req,res)=>res.json({ok:true,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,questionnaire:SIMPLE_1040_QUESTIONS,safety:'Synthetic or redacted internal QA only. Real taxpayer data, signatures, filing, and e-file remain blocked.'}));
app.get('/api/tax/forms/1040-simple-w2/field-map', (req,res)=>res.json({ok:true,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,field_map:buildSimple1040FieldMapReport()}));
app.get('/api/tax/forms/1040-simple-w2/readiness', (req,res)=>{
  const evidence=simple1040Evidence();
  const automated=evidence.automatedAssertions||{};
  res.json({ok:true,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,readiness:buildSimple1040Readiness({deterministicCalculationTestsPassed:Object.keys(automated).length>0&&Object.values(automated).every(Boolean),automatedSamplePdfGenerated:Boolean(evidence.samplePdf),automatedRenderPassed:evidence.renderEvidence?.automatedRenderPassed===true})});
});
app.post('/api/tax/forms/1040-simple-w2/ai-helper-state', (req,res)=>{
  const state=buildSimple1040InterviewState(req.body||{});
  res.status(state.validation.ok||state.nextQuestion?200:422).json({ok:true,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,state});
});
app.post('/api/tax/forms/1040-simple-w2/completion-plan', (req,res)=>{
  const plan=buildSimple1040CompletionPlan(req.body||{});
  res.status(plan.ok?200:422).json({ok:plan.ok,version:APP_VERSION,engine_version:SIMPLE_1040_VERSION,plan});
});
app.post('/api/staff/tax/forms/1040-simple-w2/draft-pdf', requireStaff, async (req,res)=>{
  try {
    const buffer=await createSimple1040DraftPdfBuffer(req.body||{});
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition','attachment; filename=1040-simple-w2-controlled-sample.pdf');
    res.setHeader('Cache-Control','no-store');
    return res.send(buffer);
  } catch (error) {
    return res.status(422).json({ok:false,version:APP_VERSION,error:String(error.message||error),release_boundary:'Sample/internal QA only; no real taxpayer data, signature, filing, or submission.'});
  }
});


app.get('/api/tax/calculations/readiness', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, engine_version: taxCalculationEngine.VERSION, tax_year: taxCalculationEngine.TAX_YEAR, supported_narrow_lanes: ['Schedule C arithmetic organizer','Schedule SE regular-method arithmetic','Schedule B aggregation and routing','Form 1040-X column arithmetic','Form 9465 payment organizer','Form 433-F monthly arithmetic'], boundary: 'These deterministic narrow lanes do not replace form-year verification, complete tax law, supporting documents, human semantic review, visual QA, professional approval, owner release, filing, or IRS acceptance.' });
});
for (const [route, calculator] of Object.entries({
  '/api/tax/calculations/schedule-c': taxCalculationEngine.calculateScheduleC,
  '/api/tax/calculations/schedule-se': taxCalculationEngine.calculateScheduleSE,
  '/api/tax/calculations/schedule-b': taxCalculationEngine.calculateScheduleB,
  '/api/tax/calculations/form-1040-x': taxCalculationEngine.calculate1040X,
  '/api/tax/calculations/form-9465': taxCalculationEngine.build9465Organizer,
  '/api/tax/calculations/form-433-f': taxCalculationEngine.calculate433F
})) {
  app.post(route, requireUser, (req, res) => {
    try { res.json({ ok: true, version: APP_VERSION, calculation: calculator(req.body || {}), filing_or_submission_status: 'not_submitted', professional_review_required: true }); }
    catch (error) { res.status(422).json({ ok: false, error: error.message }); }
  });
}

let xfaInventoryCache = null;
app.get('/api/staff/official-forms/xfa-compatibility', requireStaff, async (req, res) => {
  try {
    if (!xfaInventoryCache || String(req.query.refresh || '') === 'true') xfaInventoryCache = await xfaCompatibility.inventory(path.join(__dirname, 'assets', 'official-forms'));
    res.json({ ok: true, version: APP_VERSION, inventory: xfaInventoryCache });
  } catch (error) { res.status(500).json({ ok: false, error: error.message }); }
});


app.get('/api/admin/dependency-provenance', adminGuard, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.json({
    ok: true,
    version: APP_VERSION,
    evidence: dependencyEvidenceSummary(),
    boundary: 'Dependency evidence records the packaged software supply chain. It does not prove production deployment or future vulnerability status.'
  });
});

app.get('/api/admin/dependency-sbom', adminGuard, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.json({ ok: true, version: APP_VERSION, sbom: dependencySbom() });
});

app.use((error, req, res, next) => {
  if (!(error instanceof multer.MulterError) && !isMultipartRequest(req)) return next(error);
  const payload = uploadErrorPayload(error, req);
  try {
    store.addEvent('upload_request_rejected', {
      code: payload.code,
      maximum_file_size_mb: payload.upload_limits.maximum_file_size_mb,
      maximum_files_per_request: payload.upload_limits.maximum_files_per_request
    }, req);
  } catch (_auditError) {}
  res.status(400).json({ ...payload, version: APP_VERSION });
});

app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'API endpoint not found.' }));
app.use((req, res) => res.status(404).sendFile(path.join(__dirname, 'public', '404.html')));

async function startServer() {
  await store.initialize({ autoMigrate: String(process.env.POSTGRES_AUTO_MIGRATE || '').toLowerCase() === 'true' });
  operationalPolicies.seedPolicyDocuments(store);
  commercialTerms.ensureTemplates(store);
  await store.flush();
  return app.listen(PORT, () => console.log(`Justice Tax Solutions v${APP_VERSION} running on ${PORT} with ${store.status().active_adapter} persistence`));
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Justice Tax Solutions startup failed:', error);
    process.exit(1);
  });
}

module.exports = { app, startServer };
// v0.1.60 1040-X route markers: /api/tax/forms/1040-x/official-output-readiness /api/tax/forms/1040-x/field-map /api/tax/forms/1040-x/organizer-schema /api/tax/forms/1040-x/completion-plan /api/tax/forms/1040-x/sample-fill-audit /api/tax/forms/1040-x/verification-sheet /api/tax/forms/1040-x/draft-pdf
