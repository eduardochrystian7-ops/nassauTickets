// Em desenvolvimento, usa a URL declarada no .env. Em produção, o Nginx
// encaminha /api para o FastAPI na mesma origem pública.
const baseUrl = import.meta.env.VITE_API_URL || "/api/v1"

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(
      payload.detail || "Não foi possível comunicar com a API.",
    )
  }

  return payload
}

export const api = {
  registerUser(payload) {
    return request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  loginUser(payload) {
    return request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    })
  },

  listTickets() {
    return request("/tickets")
  },

  issueTicket(type) {
    return request("/tickets", {
      method: "POST",
      body: JSON.stringify({ type }),
    })
  },

  callNextTicket(desk = "Guichê 02") {
    return request("/attendance/next", {
      method: "POST",
      body: JSON.stringify({ desk }),
    })
  },

  recallTicket(ticketId) {
    return request(`/tickets/${ticketId}/recall`, {
      method: "PATCH",
    })
  },

  startAttendance(ticketId) {
    return request(`/tickets/${ticketId}/start`, {
      method: "PATCH",
    })
  },

  finishAttendance(ticketId) {
    return request(`/tickets/${ticketId}/finish`, {
      method: "PATCH",
    })
  },

  markAbsent(ticketId) {
    return request(`/tickets/${ticketId}/absent`, {
      method: "PATCH",
    })
  },

  listRecentCalls() {
    return request("/calls?limit=5")
  },

  getDailyReport() {
    return request("/reports/daily")
  },

  getAttendanceDashboard() {
    return request("/attendance/dashboard")
  },

  getReportSummary(startDate, endDate) {
    return request(`/reports/summary?start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}`)
  },
}
