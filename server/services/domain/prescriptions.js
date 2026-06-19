const postgres = require("../../postgres");

function createPrescriptionDomainService(deps) {
  function statusFromAction(payload = {}) {
    const action = String(payload.action || payload.status || "").toLowerCase();
    return action === "approve" || action === "aprobada"
      ? "Aprobada"
      : action === "request_new_photo" || action === "nueva foto solicitada"
        ? "Nueva foto solicitada"
        : "Rechazada";
  }

  function patchForReview(order, reviewer, payload = {}, forcedStatus = "") {
    const status = forcedStatus || statusFromAction(payload);
    return {
      pharmacistNote: String(payload.note || payload.reason || order.pharmacistNote || ""),
      rejectionReason:
        status === "Rechazada" ? String(payload.reason || order.pharmacistNote || "") : "",
      requestedNewPhotoReason:
        status === "Nueva foto solicitada"
          ? String(payload.reason || order.pharmacistNote || "")
          : "",
      reviewedBy: reviewer.id,
      reviewedByName: reviewer.customer?.name || reviewer.email,
      signature: String(payload.signature || reviewer.email),
      status
    };
  }

  async function reviewPrescription(reviewer, orderId, payload = {}, forcedStatus = "") {
    if (deps.postgresRuntimeEnabled) {
      const item = await deps.pgRepositories.orders.findOrderById(orderId);
      if (!item || !item.requiresPrescription) {
        throw new Error("Pedido con receta no encontrado.");
      }
      return postgres.transaction(async (client) => {
        const order = await deps.pgRepositories.orders.updatePrescriptionStatus(
          item.id,
          patchForReview(item, reviewer, payload, forcedStatus),
          client
        );
        if (order.prescriptionStatus === "Aprobada") {
          await deps.pgRepositories.pharmacy.appendControlledLedger(order, reviewer, client);
        }
        await deps.pgRepositories.notifications.queueNotification(
          order.userId,
          `Receta ${order.prescriptionStatus.toLowerCase()}`,
          `Pedido ${order.id}: receta ${order.prescriptionStatus.toLowerCase()}.`,
          { orderId: order.id, type: "prescription" },
          client
        );
        await deps.pgRepositories.audit.addAudit(
          reviewer,
          "order.prescription_status",
          { orderId: order.id, status: order.prescriptionStatus },
          client
        );
        const mediaData = await deps.mediaDataForOrders([order]);
        return deps.decorateOrderMedia(order, mediaData, reviewer);
      });
    }

    return deps.updateDatabase((data) => {
      const item = data.orders.find((entry) => entry.id === orderId);
      if (!item || !item.requiresPrescription) {
        throw new Error("Pedido con receta no encontrado.");
      }
      const patch = patchForReview(item, reviewer, payload, forcedStatus);
      item.prescriptionStatus = patch.status;
      item.pharmacistNote = patch.pharmacistNote;
      const reviewEvent = {
        note: patch.pharmacistNote,
        reason: patch.rejectionReason || patch.requestedNewPhotoReason || "",
        reviewedAt: new Date().toISOString(),
        reviewedBy: patch.reviewedBy,
        reviewedByName: patch.reviewedByName,
        status: patch.status
      };
      item.prescription = {
        ...item.prescription,
        status: patch.status,
        rejectionReason: patch.rejectionReason,
        requestedNewPhotoReason: patch.requestedNewPhotoReason,
        reviewedBy: patch.reviewedBy,
        reviewedByName: patch.reviewedByName,
        signature: patch.signature,
        reviewedAt: reviewEvent.reviewedAt,
        history: [reviewEvent, ...(item.prescription?.history || [])].slice(0, 25)
      };
      if (patch.status === "Aprobada") {
        deps.appendControlledLedger(data, item, reviewer);
        deps.appendPsychotropicLedger(data, item, reviewer);
      }
      deps.notifyUser(
        data,
        item.userId,
        `Receta ${patch.status.toLowerCase()}`,
        `Pedido ${item.id}: receta ${patch.status.toLowerCase()}.`,
        { orderId: item.id, type: "prescription" }
      );
      deps.addAudit(data, reviewer, "order.prescription_status", {
        orderId: item.id,
        status: patch.status
      });
      return deps.decorateOrderMedia(item, data, reviewer);
    });
  }

  return {
    reviewPrescription,
    statusFromAction
  };
}

module.exports = {
  createPrescriptionDomainService
};
