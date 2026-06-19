const { Buffer } = require("buffer");

function buildTicketText(order) {
  const rows = (order.items || [])
    .map(
      (item) =>
        `${item.quantity} x ${item.name}  S/ ${(Number(item.price || 0) * Number(item.quantity || 0)).toFixed(2)}`
    )
    .join("\n");
  return [
    "Farmacia Vida",
    `Ticket: ${order.receipt || order.id}`,
    `Pedido: ${order.id}`,
    `Cliente: ${order.customer?.name || "Venta mostrador"}`,
    rows,
    `Total: S/ ${Number(order.total || 0).toFixed(2)}`,
    "Gracias por su compra"
  ].join("\n");
}

function buildEscPosTicket(order) {
  return `\x1b@${buildTicketText(order)}\n\n\n\x1dV\x00`;
}

function registerPrintingRoutes(
  app,
  {
    addAudit,
    createInvoice,
    crypto,
    htmlEscape,
    logSensitiveAccess,
    orderForUser,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get("/api/orders/:id/invoice.html", requireAuth, async (req, res) => {
    try {
      const invoice = postgresRuntimeEnabled
        ? await (async () => {
            const order = await pgRepositories.orders.findOrderById(req.params.id);
            if (!order || !orderForUser(order, req.user)) {
              throw new Error("Pedido no encontrado.");
            }
            return pgRepositories.invoices.createInvoice(
              order,
              req.query.type || "boleta",
              req.query.documentNumber || ""
            );
          })()
        : updateDatabase((data) => {
            const order = data.orders.find((item) => item.id === req.params.id);
            if (!order || !orderForUser(order, req.user)) {
              throw new Error("Pedido no encontrado.");
            }
            const created = createInvoice(
              data,
              order,
              req.query.type || "boleta",
              req.query.documentNumber || ""
            );
            logSensitiveAccess(data, req, {
              action: "download",
              resourceId: created.id,
              resourceType: "invoice",
              subjectUserId: order.userId
            });
            addAudit(data, req.user, "invoice.create", {
              invoiceId: created.id,
              orderId: order.id
            });
            return created;
          });
      const rows = invoice.items
        .map(
          (item) =>
            `<tr><td>${htmlEscape(item.name)}</td><td>${htmlEscape(item.quantity)}</td><td>S/ ${Number(item.price).toFixed(2)}</td><td>S/ ${(item.price * item.quantity).toFixed(2)}</td></tr>`
        )
        .join("");
      res
        .type("html")
        .send(
          `<!doctype html><html><head><meta charset="utf-8"><title>${htmlEscape(invoice.series)}-${htmlEscape(invoice.number)}</title><style>body{font-family:Arial;padding:32px;color:#102a43}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #d6e7e2;padding:8px;text-align:left}.total{text-align:right;font-size:22px;font-weight:700}</style><script src="/assets/print.js" defer></script></head><body><h1>${htmlEscape(String(invoice.type).toUpperCase())} ${htmlEscape(invoice.series)}-${htmlEscape(invoice.number)}</h1><p>Cliente: ${htmlEscape(invoice.customer?.name || "")}</p><p>Documento: ${htmlEscape(invoice.documentNumber || "No registrado")}</p><table><thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><p class="total">Total: S/ ${Number(invoice.total).toFixed(2)}</p></body></html>`
        );
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get(
    "/api/admin/print/pos/:orderId",
    requireAuth,
    requirePermission("print:manage"),
    (req, res) => {
      const data = readDatabase();
      const order = data.orders.find((item) => item.id === req.params.orderId);
      if (!order) {
        res.status(404).json({ error: "Venta no encontrada." });
        return;
      }
      const format = String(req.query.format || "text");
      updateDatabase((db) => {
        db.printJobs ||= [];
        db.printJobs.unshift({
          createdAt: new Date().toISOString(),
          format,
          id: `print-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          orderId: order.id,
          requestedBy: req.user.id,
          type: "pos"
        });
      });
      if (format === "escpos") {
        res.type("application/octet-stream").send(Buffer.from(buildEscPosTicket(order), "binary"));
        return;
      }
      if (format === "html") {
        const rows = (order.items || [])
          .map(
            (item) =>
              `<tr><td>${htmlEscape(item.name)}</td><td>${htmlEscape(item.quantity)}</td><td>S/ ${Number(item.price || 0).toFixed(2)}</td></tr>`
          )
          .join("");
        res
          .type("html")
          .send(
            `<!doctype html><html><head><meta charset="utf-8"><title>${htmlEscape(order.id)}</title><style>body{font:14px monospace;margin:16px}table{width:100%}.total{font-size:18px;font-weight:700;text-align:right}</style><script src="/assets/print.js" defer></script></head><body><h1>Farmacia Vida</h1><p>${htmlEscape(order.id)}</p><table>${rows}</table><p class="total">S/ ${Number(order.total || 0).toFixed(2)}</p></body></html>`
          );
        return;
      }
      res.type("text/plain").send(buildTicketText(order));
    }
  );

  app.get(
    "/api/admin/print/cash/:sessionId",
    requireAuth,
    requirePermission("print:manage"),
    (req, res) => {
      const data = readDatabase();
      const session =
        (data.cashSessions || []).find((item) => item.id === req.params.sessionId) ||
        (data.cashShifts || []).find((item) => item.id === req.params.sessionId);
      if (!session) {
        res.status(404).json({ error: "Caja no encontrada." });
        return;
      }
      const text = [
        "Farmacia Vida",
        `Caja: ${session.id}`,
        `Sucursal: ${session.branchId || ""}`,
        `Estado: ${session.status}`,
        `Esperado: S/ ${Number(session.expectedAmount || 0).toFixed(2)}`,
        `Contado: S/ ${Number(session.closingAmount || session.countedAmount || 0).toFixed(2)}`,
        `Diferencia: S/ ${Number(session.difference || 0).toFixed(2)}`
      ].join("\n");
      if (req.query.format === "escpos") {
        res
          .type("application/octet-stream")
          .send(Buffer.from(`\x1b@${text}\n\n\n\x1dV\x00`, "binary"));
        return;
      }
      if (req.query.format === "html") {
        res
          .type("html")
          .send(
            `<!doctype html><html><head><meta charset="utf-8"><title>${htmlEscape(session.id)}</title><style>body{font:14px monospace;margin:16px;white-space:pre-wrap}</style><script src="/assets/print.js" defer></script></head><body>${htmlEscape(text)}</body></html>`
          );
        return;
      }
      res.type("text/plain").send(text);
    }
  );
}

module.exports = {
  registerPrintingRoutes
};
