const crypto = require("crypto");
const postgres = require("../../postgres");

function mapTaskRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description || "",
    area: row.area,
    priority: row.priority,
    status: row.status,
    assigneeId: row.assignee_id || "",
    dueAt: row.due_at || "",
    comments: row.comments || [],
    createdBy: row.created_by || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapIncidentRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id || "",
    type: row.type,
    severity: row.severity,
    status: row.status,
    description: row.description || "",
    escalatedTo: row.escalated_to || "",
    createdBy: row.created_by || "",
    createdAt: row.created_at,
    resolvedAt: row.resolved_at
  };
}

function mapApprovalRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    payload: row.payload || {},
    requestedBy: row.requested_by || "",
    resolvedBy: row.resolved_by || "",
    resolutionNote: row.resolution_note || "",
    createdAt: row.created_at,
    resolvedAt: row.resolved_at
  };
}

async function listTasks(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.area) {
    params.push(filters.area);
    where.push(`area = $${params.length}`);
  }
  if (filters.assigneeId) {
    params.push(filters.assigneeId);
    where.push(`assignee_id = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from internal_tasks ${where.length ? `where ${where.join(" and ")}` : ""} order by created_at desc`,
    params
  );
  return rows.map(mapTaskRow);
}

async function createTask(user, payload = {}, client = postgres) {
  const title = String(payload.title || "").trim();
  if (!title) {
    throw new Error("La tarea requiere titulo.");
  }
  const { rows } = await client.query(
    `insert into internal_tasks (
      id, title, description, area, priority, status, assignee_id, due_at, comments,
      created_by, created_at, updated_at
    ) values ($1, $2, $3, $4, $5, 'Pendiente', $6, $7, '[]'::jsonb, $8, now(), null)
    returning *`,
    [
      `task-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      title,
      String(payload.description || ""),
      String(payload.area || "farmacia"),
      String(payload.priority || "media"),
      payload.assigneeId || null,
      payload.dueAt || null,
      user.id
    ]
  );
  return mapTaskRow(rows[0]);
}

async function updateTask(id, payload = {}, client = postgres) {
  const current = await client.query("select * from internal_tasks where id = $1", [id]);
  if (!current.rows[0]) {
    throw new Error("Tarea no encontrada.");
  }
  const task = mapTaskRow(current.rows[0]);
  const next = {
    title: payload.title === undefined ? task.title : String(payload.title),
    description:
      payload.description === undefined ? task.description : String(payload.description || ""),
    area: payload.area === undefined ? task.area : String(payload.area),
    priority: payload.priority === undefined ? task.priority : String(payload.priority),
    status: payload.status === undefined ? task.status : String(payload.status),
    assigneeId:
      payload.assigneeId === undefined ? task.assigneeId : String(payload.assigneeId || ""),
    dueAt: payload.dueAt === undefined ? task.dueAt : payload.dueAt || null
  };
  const { rows } = await client.query(
    `update internal_tasks
     set title = $2,
         description = $3,
         area = $4,
         priority = $5,
         status = $6,
         assignee_id = $7,
         due_at = $8,
         updated_at = now()
     where id = $1
     returning *`,
    [
      id,
      next.title,
      next.description,
      next.area,
      next.priority,
      next.status,
      next.assigneeId || null,
      next.dueAt || null
    ]
  );
  return mapTaskRow(rows[0]);
}

async function addTaskComment(id, user, payload = {}, client = postgres) {
  const { rows } = await client.query("select * from internal_tasks where id = $1", [id]);
  if (!rows[0]) {
    throw new Error("Tarea no encontrada.");
  }
  const comments = rows[0].comments || [];
  comments.unshift({
    id: `comment-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    body: String(payload.body || ""),
    createdBy: user.id,
    createdAt: new Date().toISOString()
  });
  const result = await client.query(
    `update internal_tasks
     set comments = $2::jsonb,
         updated_at = now()
     where id = $1
     returning *`,
    [id, JSON.stringify(comments)]
  );
  return mapTaskRow(result.rows[0]);
}

async function listIncidents(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.createdBy) {
    params.push(filters.createdBy);
    where.push(`created_by = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.type) {
    params.push(filters.type);
    where.push(`type = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from incidents ${where.length ? `where ${where.join(" and ")}` : ""} order by created_at desc`,
    params
  );
  return rows.map(mapIncidentRow);
}

async function createIncident(user, payload = {}, client = postgres) {
  const description = String(payload.description || "");
  if (!description) {
    throw new Error("La incidencia requiere descripcion.");
  }
  const { rows } = await client.query(
    `insert into incidents (
      id, order_id, type, severity, status, description, escalated_to, created_by, created_at
    ) values ($1, $2, $3, $4, 'Abierta', $5, $6, $7, now())
    returning *`,
    [
      `incident-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.orderId || null,
      String(payload.type || "operativa"),
      String(payload.severity || "media"),
      description,
      payload.escalatedTo || null,
      user.id
    ]
  );
  return mapIncidentRow(rows[0]);
}

async function updateIncident(id, payload = {}, client = postgres) {
  const current = await client.query("select * from incidents where id = $1", [id]);
  if (!current.rows[0]) {
    throw new Error("Incidencia no encontrada.");
  }
  const incident = mapIncidentRow(current.rows[0]);
  const next = {
    status: payload.status === undefined ? incident.status : String(payload.status),
    severity: payload.severity === undefined ? incident.severity : String(payload.severity),
    description:
      payload.description === undefined ? incident.description : String(payload.description || ""),
    escalatedTo:
      payload.escalatedTo === undefined ? incident.escalatedTo : String(payload.escalatedTo || "")
  };
  const { rows } = await client.query(
    `update incidents
     set status = $2,
         severity = $3,
         description = $4,
         escalated_to = $5,
         resolved_at = case when $2 = 'Resuelta' then now() else resolved_at end
     where id = $1
     returning *`,
    [id, next.status, next.severity, next.description, next.escalatedTo || null]
  );
  return mapIncidentRow(rows[0]);
}

async function listApprovals(client = postgres) {
  const { rows } = await client.query("select * from pending_approvals order by created_at desc");
  return rows.map(mapApprovalRow);
}

async function createApproval(user, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into pending_approvals (id, type, status, payload, requested_by, created_at)
     values ($1, $2, 'Pendiente', $3::jsonb, $4, now())
     returning *`,
    [
      `approval-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      String(payload.type || "manual"),
      JSON.stringify(payload.payload || {}),
      user.id
    ]
  );
  return mapApprovalRow(rows[0]);
}

async function resolveApproval(id, user, payload = {}, client = postgres) {
  const status = String(payload.status || "Aprobada");
  if (!["Aprobada", "Rechazada"].includes(status)) {
    throw new Error("Estado de aprobacion invalido.");
  }
  const { rows } = await client.query(
    `update pending_approvals
     set status = $2,
         resolution_note = $3,
         resolved_by = $4,
         resolved_at = now()
     where id = $1
     returning *`,
    [id, status, String(payload.note || ""), user.id]
  );
  if (!rows[0]) {
    throw new Error("Aprobacion no encontrada.");
  }
  return mapApprovalRow(rows[0]);
}

module.exports = {
  addTaskComment,
  createApproval,
  createIncident,
  createTask,
  listApprovals,
  listIncidents,
  listTasks,
  resolveApproval,
  updateIncident,
  updateTask
};
