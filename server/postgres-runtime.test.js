const fs = require("fs");
const http = require("http");
const path = require("path");
const crypto = require("crypto");
const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

const shouldRun = process.env.PERSISTENCE_DRIVER === "postgres" && !!process.env.DATABASE_URL;

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function request(baseUrl, pathName, options = {}) {
  const response = await fetch(`${baseUrl}${pathName}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  return { response, payload };
}

function mediaToken(uploadId, user, options = {}) {
  return jwt.sign(
    {
      jti: options.tokenId,
      uploadId,
      sub: user.id,
      role: user.role,
      type: "media"
    },
    process.env.JWT_SECRET,
    { expiresIn: options.expiresIn || "15m" }
  );
}

test("postgres runtime supports auth, orders, reports and cash", { skip: !shouldRun }, async () => {
  process.env.JWT_SECRET ||= "test-secret-for-postgres-runtime";
  process.env.REFRESH_TOKEN_SECRET ||= "test-refresh-secret-for-postgres-runtime";
  process.env.PAYMENT_WEBHOOK_SECRET ||= "test-payment-secret-for-postgres-runtime";

  if (process.env.POSTGRES_TEST_AUTO_SETUP === "true") {
    const { migrate } = require("./migrate");
    const { seedPostgres } = require("./seed-postgres");
    await migrate({ log: false });
    await seedPostgres({ closePool: false, log: false });
  }

  const app = require("./index");
  const postgres = require("./postgres");
  const pgRepositories = require("./repositories/postgres");
  const { server, baseUrl } = await startServer(app);
  const uploadDir = path.join(__dirname, "uploads", "postgres-runtime");
  const mediaBody = `postgres private media ${Date.now()}`;
  const mediaFile = path.join(uploadDir, `private-${Date.now()}-${crypto.randomUUID()}.txt`);

  try {
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(mediaFile, mediaBody);

    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    assert.equal(adminLogin.response.status, 200);

    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(clientLogin.response.status, 200);

    const branches = await request(baseUrl, "/api/branches");
    assert.equal(branches.response.status, 200);
    assert.ok(branches.payload.branches.length > 0);

    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: "paracetamol", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(createdOrder.response.status, 201);
    assert.equal(createdOrder.payload.order.inventoryStatus, "reserved");

    const paymentProviders = await request(baseUrl, "/api/admin/payments/providers", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(paymentProviders.response.status, 200);
    assert.ok(paymentProviders.payload.providers.some((provider) => provider.id === "culqi"));

    const upsertedProvider = await request(baseUrl, "/api/admin/payments/providers", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        active: true,
        id: "izipay",
        mode: "sandbox",
        name: "Izipay CI",
        publicKeyMasked: "izi_ci_****"
      })
    });
    assert.equal(upsertedProvider.response.status, 201);
    assert.equal(upsertedProvider.payload.provider.id, "izipay");

    const cardToken = await request(baseUrl, "/api/payments/tokenize", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({ last4: "4242", provider: "culqi" })
    });
    assert.equal(cardToken.response.status, 201);
    assert.equal(cardToken.payload.token.last4, "4242");

    const refund = await request(baseUrl, "/api/payments/refunds", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        amount: 1,
        orderId: createdOrder.payload.order.id,
        provider: "manual",
        reason: "Reembolso CI"
      })
    });
    assert.equal(refund.response.status, 201);
    assert.equal(refund.payload.refund.orderId, createdOrder.payload.order.id);

    const paymentReconciliation = await request(
      baseUrl,
      "/api/admin/payments/reconciliation/auto",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(paymentReconciliation.response.status, 200);
    assert.ok(paymentReconciliation.payload.reconciliation.rows);

    const chatMessage = await request(baseUrl, "/api/internal-chat/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        body: "Mensaje interno CI",
        orderId: createdOrder.payload.order.id,
        participants: [adminLogin.payload.user.id, clientLogin.payload.user.id]
      })
    });
    assert.equal(chatMessage.response.status, 201);
    assert.equal(chatMessage.payload.message.body, "Mensaje interno CI");
    const chatThreads = await request(
      baseUrl,
      `/api/internal-chat/threads?orderId=${encodeURIComponent(createdOrder.payload.order.id)}`,
      { headers: { Authorization: `Bearer ${adminLogin.payload.token}` } }
    );
    assert.equal(chatThreads.response.status, 200);
    assert.ok(chatThreads.payload.threads.length >= 1);

    const ocr = await request(baseUrl, "/api/pharmacist/prescriptions/ocr", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        text: "Dr. CI indica Paracetamol el 2026-06-17"
      })
    });
    assert.equal(ocr.response.status, 201);
    const ocrDetail = await request(
      baseUrl,
      `/api/pharmacist/prescriptions/ocr/${encodeURIComponent(ocr.payload.scan.id)}`,
      { headers: { Authorization: `Bearer ${adminLogin.payload.token}` } }
    );
    assert.equal(ocrDetail.response.status, 200);

    const fiscalCompany = await request(baseUrl, "/api/admin/companies", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        fiscalAddress: "Av. CI 123",
        legalName: "Farmacia Vida CI",
        ruc: `20${Date.now().toString().slice(-9)}`
      })
    });
    assert.equal(fiscalCompany.response.status, 201);
    const fiscalCompanies = await request(baseUrl, "/api/admin/companies", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(fiscalCompanies.response.status, 200);
    assert.ok(
      fiscalCompanies.payload.companies.some((item) => item.id === fiscalCompany.payload.company.id)
    );
    const taxConfig = await request(baseUrl, "/api/admin/taxes/config", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({ exemptProductIds: ["gift-card"], igvPercent: 18 })
    });
    assert.equal(taxConfig.response.status, 200);
    assert.equal(taxConfig.payload.taxConfig.igvPercent, 18);
    const taxReport = await request(baseUrl, "/api/admin/taxes/report", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(taxReport.response.status, 200);
    assert.ok(Array.isArray(taxReport.payload.report.rows));

    const commercialObservability = await request(baseUrl, "/api/admin/observability/commercial", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(commercialObservability.response.status, 200);
    assert.ok(commercialObservability.payload.commercial.snapshot.id);
    const observabilityHistory = await request(
      baseUrl,
      "/api/admin/observability/commercial/history",
      {
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(observabilityHistory.response.status, 200);
    assert.ok(
      observabilityHistory.payload.snapshots.some(
        (item) => item.id === commercialObservability.payload.commercial.snapshot.id
      )
    );

    const summary = await request(baseUrl, "/api/admin/reports/summary", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(summary.response.status, 200);
    assert.ok(summary.payload.summary.totalOrders >= 1);

    const openedCash = await request(baseUrl, "/api/admin/cash/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        branchId: "central-lima",
        openingAmount: 50
      })
    });
    assert.equal(openedCash.response.status, 201);

    const task = await request(baseUrl, "/api/admin/tasks", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        area: "operaciones",
        priority: "alta",
        title: "Validar repositorios PostgreSQL"
      })
    });
    assert.equal(task.response.status, 201);
    assert.equal(task.payload.task.status, "Pendiente");

    const taskComment = await request(
      baseUrl,
      `/api/admin/tasks/${task.payload.task.id}/comments`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ body: "Comentario de prueba PostgreSQL" })
      }
    );
    assert.equal(taskComment.response.status, 200);
    assert.equal(taskComment.payload.task.comments.length, 1);

    const incident = await request(baseUrl, "/api/incidents", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        description: "Incidencia de prueba PostgreSQL",
        severity: "alta",
        type: "operativa"
      })
    });
    assert.equal(incident.response.status, 201);

    const approval = await request(baseUrl, "/api/admin/approvals", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        payload: { source: "postgres-runtime-test" },
        type: "manual"
      })
    });
    assert.equal(approval.response.status, 201);
    const resolvedApproval = await request(
      baseUrl,
      `/api/admin/approvals/${approval.payload.approval.id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ note: "OK", status: "Aprobada" })
      }
    );
    assert.equal(resolvedApproval.response.status, 200);
    assert.equal(resolvedApproval.payload.approval.status, "Aprobada");

    const purchaseOrder = await request(baseUrl, "/api/admin/purchase-orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        branchId: "central-lima",
        items: [{ productId: "paracetamol", quantity: 1, unitCost: 1.5 }]
      })
    });
    assert.equal(purchaseOrder.response.status, 201);

    const receivedPurchase = await request(
      baseUrl,
      `/api/admin/purchase-orders/${purchaseOrder.payload.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({
          items: [
            {
              expiresAt: "2030-01-01",
              lotNumber: "PG-CI-001",
              productId: "paracetamol",
              quantityReceived: 1,
              unitCost: 1.5
            }
          ]
        })
      }
    );
    assert.equal(receivedPurchase.response.status, 200);

    const createdReturn = await request(baseUrl, "/api/admin/returns", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: "paracetamol", quantity: 1, restock: false }],
        orderId: createdOrder.payload.order.id,
        reason: "Prueba PostgreSQL"
      })
    });
    assert.equal(createdReturn.response.status, 201);

    const warranty = await request(baseUrl, "/api/warranty/claims", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        description: "Garantia de prueba PostgreSQL",
        orderId: createdOrder.payload.order.id,
        productId: "paracetamol"
      })
    });
    assert.equal(warranty.response.status, 201);
    const resolvedWarranty = await request(
      baseUrl,
      `/api/admin/warranty/claims/${warranty.payload.claim.id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ resolution: "Resuelta en CI", status: "Resuelta" })
      }
    );
    assert.equal(resolvedWarranty.response.status, 200);
    assert.equal(resolvedWarranty.payload.claim.status, "Resuelta");

    const complaint = await request(baseUrl, "/api/complaints", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        description: "Reclamo de prueba PostgreSQL",
        orderId: createdOrder.payload.order.id,
        type: "reclamo"
      })
    });
    assert.equal(complaint.response.status, 201);
    const updatedComplaint = await request(
      baseUrl,
      `/api/admin/complaints/${complaint.payload.complaint.id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ resolution: "Atendido en CI", status: "Cerrado" })
      }
    );
    assert.equal(updatedComplaint.response.status, 200);

    const regulatedBook = await request(baseUrl, "/api/admin/regulated/book", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(regulatedBook.response.status, 200);
    assert.ok(Array.isArray(regulatedBook.payload.ledger));

    const pharmacovigilance = await request(baseUrl, "/api/pharmacovigilance/reports", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        notes: "Seguimiento de prueba",
        productId: "paracetamol",
        reaction: "Nausea leve",
        severity: "leve"
      })
    });
    assert.equal(pharmacovigilance.response.status, 201);

    const document = await request(baseUrl, "/api/admin/documents", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        expiresAt: "2030-01-01T00:00:00.000Z",
        metadata: { source: "postgres-runtime-test" },
        ownerId: "central-lima",
        ownerType: "branch",
        title: "Documento PG CI",
        type: "capacitacion"
      })
    });
    assert.equal(document.response.status, 201);
    const documents = await request(baseUrl, "/api/admin/documents", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(documents.response.status, 200);
    assert.ok(documents.payload.documents.some((item) => item.id === document.payload.document.id));

    const expiringDocuments = await request(baseUrl, "/api/admin/documents/expiring?days=99999", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(expiringDocuments.response.status, 200);
    assert.ok(
      expiringDocuments.payload.documents.some((item) => item.id === document.payload.document.id)
    );

    const article = await request(baseUrl, "/api/admin/help/articles", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        body: "Validar caja, recetas pendientes y temperaturas fuera de rango.",
        category: "ci-postgres",
        title: "Checklist PG CI"
      })
    });
    assert.equal(article.response.status, 201);
    const helpArticles = await request(baseUrl, "/api/help/articles?category=ci-postgres", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(helpArticles.response.status, 200);
    assert.ok(helpArticles.payload.articles.some((item) => item.id === article.payload.article.id));

    const training = await request(baseUrl, "/api/admin/training/reset", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({ resetOrders: false })
    });
    assert.equal(training.response.status, 201);

    const zone = await request(baseUrl, "/api/admin/geofences", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        branchId: "central-lima",
        deliveryFee: 5,
        name: "Zona PG CI",
        polygon: [
          { latitude: -12.03, longitude: -77.05 },
          { latitude: -12.05, longitude: -77.05 },
          { latitude: -12.05, longitude: -77.03 }
        ]
      })
    });
    assert.equal(zone.response.status, 201);
    const zones = await request(baseUrl, "/api/admin/geofences", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(zones.response.status, 200);
    assert.ok(zones.payload.zones.some((item) => item.id === zone.payload.zone.id));

    const coldLog = await request(baseUrl, "/api/delivery/cold-chain/logs", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        forceColdChain: true,
        orderId: createdOrder.payload.order.id,
        temperatureC: 12
      })
    });
    assert.equal(coldLog.response.status, 201);
    assert.equal(coldLog.payload.log.status, "Fuera de rango");
    const coldReport = await request(baseUrl, "/api/admin/cold-chain/report", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(coldReport.response.status, 200);
    assert.ok(coldReport.payload.report.outOfRange >= 1);

    const adherenceProgram = await request(baseUrl, "/api/adherence/programs", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        condition: "Tratamiento cronico CI",
        products: ["paracetamol"],
        userId: clientLogin.payload.user.id
      })
    });
    assert.equal(adherenceProgram.response.status, 201);
    assert.equal(adherenceProgram.payload.program.userId, clientLogin.payload.user.id);

    const reminder = await request(baseUrl, "/api/reminders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        nextAt: new Date().toISOString(),
        productName: "Paracetamol",
        schedule: "Cada 8 horas"
      })
    });
    assert.equal(reminder.response.status, 201);
    assert.equal(reminder.payload.reminder.productName, "Paracetamol");

    const subscription = await request(baseUrl, "/api/subscriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        cadenceDays: 30,
        items: [{ id: "paracetamol", quantity: 1 }],
        nextRunAt: new Date().toISOString(),
        reminderDaysBefore: 3
      })
    });
    assert.equal(subscription.response.status, 201);
    const subscriptions = await request(baseUrl, "/api/subscriptions", {
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    assert.equal(subscriptions.response.status, 200);
    assert.ok(
      subscriptions.payload.subscriptions.some(
        (item) => item.id === subscription.payload.subscription.id
      )
    );
    const dueSubscriptions = await request(baseUrl, "/api/admin/subscriptions/due-reminders", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(dueSubscriptions.response.status, 200);
    assert.ok(
      dueSubscriptions.payload.reminders.some(
        (item) => item.subscriptionId === subscription.payload.subscription.id
      )
    );
    const updatedSubscription = await request(
      baseUrl,
      `/api/subscriptions/${subscription.payload.subscription.id}`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
        body: JSON.stringify({ status: "Pausada" })
      }
    );
    assert.equal(updatedSubscription.response.status, 200);
    assert.equal(updatedSubscription.payload.subscription.status, "Pausada");

    const adherencePanel = await request(baseUrl, "/api/adherence/panel", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(adherencePanel.response.status, 200);
    assert.ok(Array.isArray(adherencePanel.payload.adherence.recurrentPatients));

    const invoiceResponse = await fetch(
      `${baseUrl}/api/orders/${encodeURIComponent(createdOrder.payload.order.id)}/invoice.html`,
      {
        headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
      }
    );
    assert.equal(invoiceResponse.status, 200, await invoiceResponse.text());

    const sunatProvider = await request(baseUrl, "/api/admin/sunat/provider", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        active: true,
        mode: "sandbox",
        provider: "proveedor-ci"
      })
    });
    assert.equal(sunatProvider.response.status, 200);
    assert.equal(sunatProvider.payload.provider.ready, true);

    const sunat = await request(
      baseUrl,
      `/api/sunat/documents/invoice-${createdOrder.payload.order.id}/send-real`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ providerResponse: { code: "0", description: "CI aceptado" } })
      }
    );
    assert.equal(sunat.response.status, 200);
    assert.equal(sunat.payload.sunatDocument.tributaryStatus, "aceptado");

    const sunatStatus = await request(
      baseUrl,
      `/api/sunat/documents/${sunat.payload.sunatDocument.id}/status`,
      {
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(sunatStatus.response.status, 200);

    const sunatNote = await request(
      baseUrl,
      `/api/sunat/documents/${sunat.payload.sunatDocument.id}/notes`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ amount: 1, reason: "Ajuste CI", type: "credit" })
      }
    );
    assert.equal(sunatNote.response.status, 201);

    const certificate = await request(baseUrl, "/api/admin/signatures/certificates", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        name: "Certificado CI",
        owner: "Farmacia Vida",
        serialNumber: "CI-123"
      })
    });
    assert.equal(certificate.response.status, 201);
    const signature = await request(baseUrl, "/api/signatures", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        certificateId: certificate.payload.certificate.id,
        resourceId: `invoice-${createdOrder.payload.order.id}`,
        resourceType: "invoice"
      })
    });
    assert.equal(signature.response.status, 201);
    const signatures = await request(baseUrl, "/api/admin/signatures", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(signatures.response.status, 200);
    assert.ok(
      signatures.payload.signatures.some((item) => item.id === signature.payload.signature.id)
    );

    const uploadRecord = await pgRepositories.uploads.storeUpload({
      createdAt: new Date().toISOString(),
      fileName: path.basename(mediaFile),
      id: `pg-upload-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      mimeType: "text/plain",
      originalName: "receta-pg.txt",
      privatePath: mediaFile,
      size: mediaBody.length,
      type: "prescription",
      userId: clientLogin.payload.user.id
    });
    const tokenId = `pg-media-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const token = mediaToken(uploadRecord.id, clientLogin.payload.user, { tokenId });
    const mediaResponse = await fetch(`${baseUrl}/api/media/${encodeURIComponent(token)}`);
    assert.equal(mediaResponse.status, 200, await mediaResponse.text());

    const sensitiveAccess = await request(
      baseUrl,
      `/api/admin/privacy/access-log?resourceType=prescription`,
      {
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(sensitiveAccess.response.status, 200);
    assert.ok(
      sensitiveAccess.payload.accessLog.some((entry) => entry.resourceId === uploadRecord.id)
    );

    const revocation = await request(baseUrl, "/api/admin/media/tokens/revoke", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        reason: "Prueba PostgreSQL",
        tokenId,
        uploadId: uploadRecord.id
      })
    });
    assert.equal(revocation.response.status, 201);
    const revokedMediaResponse = await fetch(`${baseUrl}/api/media/${encodeURIComponent(token)}`);
    assert.equal(revokedMediaResponse.status, 403);

    const userToken = mediaToken(uploadRecord.id, clientLogin.payload.user, {
      tokenId: `pg-media-user-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
    });
    const userTokenMediaResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(userToken)}`
    );
    assert.equal(userTokenMediaResponse.status, 200, await userTokenMediaResponse.text());
    const userMediaRevocation = await request(baseUrl, "/api/admin/media/tokens/revoke-user", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        reason: "Revocacion masiva CI",
        uploadType: "prescription",
        userId: clientLogin.payload.user.id
      })
    });
    assert.equal(userMediaRevocation.response.status, 201);
    const revokedUserMediaResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(userToken)}`
    );
    assert.equal(revokedUserMediaResponse.status, 403);

    const documentUploadRecord = await pgRepositories.uploads.storeUpload({
      createdAt: new Date().toISOString(),
      fileName: path.basename(mediaFile),
      id: `pg-upload-doc-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      mimeType: "text/plain",
      originalName: "comprobante-documento-pg.txt",
      privatePath: mediaFile,
      size: mediaBody.length,
      type: "payment",
      userId: clientLogin.payload.user.id
    });
    const documentToken = mediaToken(documentUploadRecord.id, clientLogin.payload.user, {
      tokenId: `pg-media-document-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
    });
    const documentMediaResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(documentToken)}`
    );
    assert.equal(documentMediaResponse.status, 200, await documentMediaResponse.text());
    const documentRevocation = await request(
      baseUrl,
      `/api/admin/media/documents/${encodeURIComponent(documentUploadRecord.id)}/revoke`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
        body: JSON.stringify({ reason: "Revocacion por documento CI" })
      }
    );
    assert.equal(documentRevocation.response.status, 201);
    const revokedDocumentMediaResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(documentToken)}`
    );
    assert.equal(revokedDocumentMediaResponse.status, 403);

    const retention = await request(baseUrl, "/api/admin/privacy/retention/run", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminLogin.payload.token}`,
        "x-reauth-token": "ci-reauth"
      },
      body: JSON.stringify({ confirmDelete: false, days: 365 })
    });
    assert.equal(retention.response.status, 200);
    const retentionRuns = await request(baseUrl, "/api/admin/privacy/retention/runs", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(retentionRuns.response.status, 200);
    assert.ok(retentionRuns.payload.runs.length >= 1);

    const consent = await request(baseUrl, "/api/consents", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({ text: "Acepto", type: "privacy", version: "ci" })
    });
    assert.equal(consent.response.status, 201);
    const consents = await request(baseUrl, "/api/consents", {
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    assert.equal(consents.response.status, 200);
    assert.ok(consents.payload.consents.some((item) => item.id === consent.payload.consent.id));

    const riskDashboard = await request(baseUrl, "/api/admin/risks/dashboard", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(riskDashboard.response.status, 200);
    assert.ok(riskDashboard.payload.dashboard.totals);
    assert.ok(riskDashboard.payload.dashboard.responsibleOptions.length >= 1);

    const riskSlaPolicies = await request(baseUrl, "/api/admin/risks/sla-policies", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(riskSlaPolicies.response.status, 200);
    assert.ok(riskSlaPolicies.payload.policies.stock_critico);
    const updatedRiskSlaPolicies = await request(baseUrl, "/api/admin/risks/sla-policies", {
      method: "PUT",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        riskType: "stock_critico",
        hours: 6,
        severity: "critical"
      })
    });
    assert.equal(updatedRiskSlaPolicies.response.status, 200);
    assert.equal(updatedRiskSlaPolicies.payload.policies.stock_critico.hours, 6);

    const savedRiskFilter = await request(baseUrl, "/api/admin/risks/filters", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        filters: { severity: "warning" },
        name: "Advertencias CI"
      })
    });
    assert.equal(savedRiskFilter.response.status, 201);
    assert.equal(savedRiskFilter.payload.filter.name, "Advertencias CI");
    const riskFilters = await request(baseUrl, "/api/admin/risks/filters", {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(riskFilters.response.status, 200);
    assert.ok(
      riskFilters.payload.filters.some((item) => item.id === savedRiskFilter.payload.filter.id)
    );

    const firstRisk = [
      "criticalStock",
      "failedPayments",
      "pendingPrescriptions",
      "sensitiveAccess",
      "delayedOrders",
      "expiringProducts"
    ]
      .flatMap((key) => riskDashboard.payload.dashboard[key] || [])
      .find(Boolean);
    if (firstRisk) {
      const riskDetail = await request(
        baseUrl,
        `/api/admin/risks/${encodeURIComponent(firstRisk.riskId)}/detail?riskType=${encodeURIComponent(firstRisk.riskType)}`,
        { headers: { Authorization: `Bearer ${adminLogin.payload.token}` } }
      );
      assert.equal(riskDetail.response.status, 200);
      assert.equal(riskDetail.payload.risk.riskId, firstRisk.riskId);
    }

    const dueAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const resolvedAt = new Date().toISOString();
    const riskResolution = await request(baseUrl, "/api/admin/risks/ci-risk/resolve", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        comment: "Atendido en prueba PostgreSQL",
        dueAt,
        metadata: { source: "postgres-runtime-test" },
        resolvedAt,
        riskType: "manual"
      })
    });
    assert.equal(riskResolution.response.status, 201);
    assert.equal(riskResolution.payload.resolution.riskId, "ci-risk");
    assert.equal(riskResolution.payload.resolution.dueAt, dueAt);
    assert.equal(riskResolution.payload.resolution.resolvedAt, resolvedAt);

    const riskCsv = await fetch(`${baseUrl}/api/admin/risks/dashboard?format=csv`, {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(riskCsv.status, 200);
    assert.match(await riskCsv.text(), /tipo,severidad,id/);

    const sensitiveAccessCsv = await fetch(`${baseUrl}/api/admin/privacy/access-log?format=csv`, {
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
    });
    assert.equal(sensitiveAccessCsv.status, 200);
    assert.match(await sensitiveAccessCsv.text(), /fecha,actor,rol/);
  } finally {
    if (process.env.KEEP_POSTGRES_TEST_MEDIA !== "true") {
      fs.rmSync(mediaFile, { force: true });
    }
    await new Promise((resolve) => server.close(resolve));
    await postgres.close();
  }
});
