const fs = require("fs");
const path = require("path");

const { createSeed } = require("./seed");
const { getRequestContext } = require("./observability");

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "data", "db.json");
const dataDir = path.dirname(dbPath);

function ensureDatabase() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(dbPath)) {
    writeDatabase(createSeed());
  }
}

function readDatabase() {
  ensureDatabase();
  const data = JSON.parse(fs.readFileSync(dbPath, "utf8"));
  data.pushTokens ||= [];
  data.notifications ||= [];
  data.paymentEvents ||= [];
  data.refreshTokens ||= [];
  data.auditLog ||= [];
  data.uploads ||= [];
  data.branches ||= [];
  data.branchInventory ||= [];
  data.coupons ||= [];
  data.promotions ||= [];
  data.batches ||= [];
  data.suppliers ||= [];
  data.purchaseOrders ||= [];
  data.supportTickets ||= [];
  data.loyaltyAccounts ||= [];
  data.invoices ||= [];
  data.shifts ||= [];
  data.cashSessions ||= [];
  data.controlledLedger ||= [];
  data.regulatedAlerts ||= [];
  data.crmCampaigns ||= [];
  data.medicationReminders ||= [];
  data.offlineSync ||= [];
  data.sunatDocuments ||= [];
  data.inventoryMovements ||= [];
  data.branchTransfers ||= [];
  data.notificationTemplates ||= [];
  data.returns ||= [];
  data.creditNotes ||= [];
  data.customerProfiles ||= [];
  data.automationAlerts ||= [];
  data.priceRules ||= [];
  data.priceChangeRequests ||= [];
  data.priceHistory ||= [];
  data.cashShifts ||= [];
  data.internalTasks ||= [];
  data.deliveryTracking ||= [];
  data.sensitiveAccessLog ||= [];
  data.privacyAlerts ||= [];
  data.retentionRuns ||= [];
  data.mediaTokenRevocations ||= [];
  data.blockedIps ||= [];
  data.deviceSessions ||= [];
  data.twoFactorChallenges ||= [];
  data.pickupReservations ||= [];
  data.whatsappOrders ||= [];
  data.printJobs ||= [];
  data.mermaReports ||= [];
  data.drugInteractions ||= [];
  data.substitutionApprovals ||= [];
  data.incidents ||= [];
  data.pendingApprovals ||= [];
  data.alertRules ||= [];
  data.employeeSchedules ||= [];
  data.shiftAssignments ||= [];
  data.appSettings ||= {};
  data.externalAuditExports ||= [];
  data.adherencePrograms ||= [];
  data.subscriptions ||= [];
  data.whatsappConversations ||= [];
  data.whatsappTemplates ||= [];
  data.internalChats ||= [];
  data.ocrScans ||= [];
  data.productMonographs ||= [];
  data.loyaltyConfig ||= {};
  data.loyaltyRedemptions ||= [];
  data.warrantyClaims ||= [];
  data.complaintBook ||= [];
  data.companies ||= [];
  data.taxConfig ||= {};
  data.accountingExports ||= [];
  data.documents ||= [];
  data.helpArticles ||= [];
  data.trainingSessions ||= [];
  data.eventQueue ||= [];
  data.backgroundJobs ||= [];
  data.internalWebhooks ||= [];
  data.apiContracts ||= [];
  data.paymentProviders ||= [];
  data.paymentTokens ||= [];
  data.refunds ||= [];
  data.paymentReconciliations ||= [];
  data.sunatProviderConfig ||= {};
  data.digitalCertificates ||= [];
  data.digitalSignatures ||= [];
  data.deliveryZones ||= [];
  data.deliveryRouteAlerts ||= [];
  data.coldChainLogs ||= [];
  data.coldChainAlerts ||= [];
  data.psychotropicPolicies ||= {};
  data.psychotropicLedger ||= [];
  data.pharmacovigilanceReports ||= [];
  data.digitalConsents ||= [];
  data.employeeInvitations ||= [];
  data.passwordPolicy ||= {};
  data.laboratoryIntegrations ||= [];
  data.laboratoryOrders ||= [];
  data.marketplaceSellers ||= [];
  data.partnerApiKeys ||= [];
  data.partnerApiLogs ||= [];
  data.partnerWebhooks ||= [];
  data.dataWarehouseSnapshots ||= [];
  data.abacPolicies ||= [];
  data.policyDecisionLog ||= [];
  data.outboxEvents ||= [];
  data.deadLetterEvents ||= [];
  data.dataCatalog ||= [];
  return data;
}

function writeDatabase(data) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const tempPath = `${dbPath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2));
  fs.renameSync(tempPath, dbPath);
  return data;
}

function updateDatabase(mutator) {
  const data = readDatabase();
  const result = mutator(data) || data;
  writeDatabase(data);
  return result;
}

function addAudit(data, actor, action, metadata = {}) {
  const request = getRequestContext();
  const criticalActions = new Set([
    "product.update",
    "product.delete",
    "barcode.stock_adjust",
    "order.cancel",
    "order.payment_status",
    "order.prescription_status",
    "sunat.cancel",
    "pos.sale",
    "return.create",
    "purchase_order.receive",
    "price.rule_create",
    "price.change_request",
    "price.change_approve",
    "expiry.writeoff",
    "cash.shift_close",
    "employee.permissions",
    "security.2fa",
    "security.ip_block",
    "privacy.retention",
    "sensitive.access",
    "incident.create",
    "approval.resolve",
    "settings.update",
    "clinical.profile_update",
    "subscription.create",
    "warranty.create",
    "complaint.create",
    "training.reset",
    "payment.refund",
    "sunat.real_send",
    "signature.create",
    "geofence.zone_upsert",
    "cold_chain.temperature",
    "psychotropic.ledger",
    "pharmacovigilance.create",
    "consent.revoke",
    "identity.invite",
    "partner.key_create",
    "policy.decision",
    "event.replay",
    "data_governance.policy"
  ]);
  data.auditLog.unshift({
    id: `audit-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    actorId: actor?.id || "system",
    actorRole: actor?.role || "system",
    action,
    metadata,
    requestId: request.requestId || "",
    ip: request.ip || "",
    userAgent: request.userAgent || "",
    severity: criticalActions.has(action) ? "critical" : "info",
    createdAt: new Date().toISOString()
  });
  data.auditLog = data.auditLog.slice(0, 250);
}

module.exports = {
  addAudit,
  dbPath,
  readDatabase,
  updateDatabase,
  writeDatabase
};
