import { useEffect, useState } from 'react'
import { IonAlert, IonIcon } from '@ionic/react'
import { businessOutline, calendarOutline, checkmarkCircleOutline, documentTextOutline, notificationsOutline, peopleOutline, personOutline, printOutline, refreshOutline, stopwatchOutline, swapHorizontalOutline, timeOutline, timerOutline, trendingDownOutline, trendingUpOutline } from 'ionicons/icons'
import { api } from './services/api'

const TYPES = {
  SP: { label: 'Preferencial', color: 'SP' },
  SG: { label: 'Geral / Recepção', color: 'SG' },
  SE: { label: 'Retirada de Laudos', color: 'SE' },
}

const dateInputValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return '—'
  const totalSeconds = Math.round(milliseconds / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
}

function meanDuration(records, startField, endField) {
  const durations = records
    .filter((record) => record[startField] && record[endField])
    .map((record) => new Date(record[endField]) - new Date(record[startField]))
    .filter((duration) => Number.isFinite(duration) && duration >= 0)
  return durations.length ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length : null
}

export default function Reports({ tickets, refresh }) {
  const [period, setPeriod] = useState('today')
  const [customDate, setCustomDate] = useState(() => dateInputValue(new Date()))
  const [showAlerts, setShowAlerts] = useState(false)
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    const timer = setInterval(() => refresh(false), 60_000)
    return () => clearInterval(timer)
  }, [refresh])

  const now = new Date()
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let startDate = dayStart
  let endDate = new Date(dayStart)
  let previousStart = null
  let previousEnd = null

  if (period === 'week') {
    startDate = new Date(dayStart)
    startDate.setDate(startDate.getDate() - 6)
    endDate.setDate(endDate.getDate() + 1)
    previousEnd = new Date(startDate)
    previousStart = new Date(previousEnd)
    previousStart.setDate(previousStart.getDate() - 7)
  } else if (period === 'month') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1)
    endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    previousStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    previousEnd = new Date(startDate)
  } else if (period === 'custom') {
    const [year, month, day] = (customDate || dateInputValue(now)).split('-').map(Number)
    startDate = new Date(year, month - 1, day)
    endDate = new Date(year, month - 1, day + 1)
  } else {
    endDate.setDate(endDate.getDate() + 1)
    previousEnd = new Date(dayStart)
    previousStart = new Date(dayStart)
    previousStart.setDate(previousStart.getDate() - 1)
  }

  const rangeStart = dateInputValue(startDate)
  const rangeEnd = dateInputValue(new Date(endDate.getTime() - 1))
  useEffect(() => {
    let cancelled = false
    api.getReportSummary(rangeStart, rangeEnd)
      .then((result) => { if (!cancelled) setSummary(result) })
      .catch(() => { if (!cancelled) setSummary(null) })
    return () => { cancelled = true }
  }, [rangeStart, rangeEnd])

  const issuedIn = (ticket, start, end) => {
    const issuedAt = new Date(ticket.issued_at)
    return Number.isFinite(issuedAt.getTime()) && issuedAt >= start && issuedAt < end
  }
  const periodTickets = tickets.filter((ticket) => issuedIn(ticket, startDate, endDate))
  const previousTickets = previousStart && previousEnd
    ? tickets.filter((ticket) => issuedIn(ticket, previousStart, previousEnd))
    : []
  const attended = periodTickets.filter((ticket) => ticket.status === 'ATENDIDA')
  const waiting = periodTickets.filter((ticket) => ticket.status === 'AGUARDANDO')
  const reportIssued = summary?.issued ?? periodTickets.length
  const reportAttended = summary?.attended ?? attended.length
  const reportWaiting = summary?.waiting ?? waiting.length
  const completionRate = summary?.completion_rate ?? (periodTickets.length ? Math.round(attended.length / periodTickets.length * 100) : 0)
  const waitingByType = Object.keys(TYPES).map((type) => ({
    type,
    count: waiting.filter((ticket) => ticket.type === type).length,
  }))
  const attendanceChange = !previousStart
    ? 'Selecione um intervalo para comparar'
    : summary
      ? summary.previous_issued
        ? `${Math.round((reportIssued - summary.previous_issued) / summary.previous_issued * 100)}% vs. período anterior`
        : reportIssued ? 'Novos atendimentos no período' : 'Sem atendimentos no período'
      : previousTickets.length
        ? `${Math.round((periodTickets.length - previousTickets.length) / previousTickets.length * 100)}% vs. período anterior`
        : periodTickets.length ? 'Novos atendimentos no período' : 'Sem atendimentos no período'
  const attendanceChangeClass = attendanceChange.startsWith('-') ? 'decrease' : ''
  const tme = summary?.average_wait_seconds == null ? meanDuration(periodTickets, 'issued_at', 'first_called_at') : summary.average_wait_seconds * 1000
  const tma = summary?.average_service_seconds == null ? meanDuration(attended, 'started_at', 'finished_at') : summary.average_service_seconds * 1000
  const countsByType = Object.keys(TYPES).map((type) => ({
    type,
    count: summary?.by_type?.find((item) => item.type === type)?.issued ?? periodTickets.filter((ticket) => ticket.type === type).length,
  }))
  const totalByType = countsByType.reduce((sum, item) => sum + item.count, 0)

  const hourlyBins = Array.from({ length: 8 }, (_, index) => {
    const hour = (index * 3 + 6) % 24
    const nextHour = (hour + 3) % 24
    const count = summary?.hourly
      ? summary.hourly.filter((item) => hour < nextHour ? item.hour >= hour && item.hour < nextHour : item.hour >= hour || item.hour < nextHour).reduce((sum, item) => sum + item.issued, 0)
      : periodTickets.filter((ticket) => {
      const ticketHour = new Date(ticket.issued_at).getHours()
      return hour < nextHour
        ? ticketHour >= hour && ticketHour < nextHour
        : ticketHour >= hour || ticketHour < nextHour
    }).length
    return { label: `${String(hour).padStart(2, '0')}h`, count }
  })
  const maxHourlyCount = Math.max(1, ...hourlyBins.map((bin) => bin.count))
  const peakBin = hourlyBins.reduce((peak, bin) => bin.count > peak.count ? bin : peak, hourlyBins[0])

  const activeStatuses = ['CHAMADA', 'CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO']
  const desks = Object.values(periodTickets.reduce((result, ticket) => {
    if (!ticket.desk) return result
    if (!result[ticket.desk]) result[ticket.desk] = { name: ticket.desk, count: 0, activeCount: 0, types: new Set() }
    result[ticket.desk].count += 1
    if (activeStatuses.includes(ticket.status)) result[ticket.desk].activeCount += 1
    result[ticket.desk].types.add(ticket.type)
    return result
  }, {})).sort((first, second) => second.activeCount - first.activeCount || second.count - first.count)
  const activeDeskCount = desks.filter((desk) => desk.activeCount > 0).length
  const alertMessage = reportWaiting
    ? `${reportWaiting} senha(s) aguardando no período selecionado: ${waitingByType.filter((item) => item.count).map((item) => `${item.type}: ${item.count}`).join(' · ')}.`
    : 'Nenhuma senha aguardando no período selecionado.'

  return <main className="reports-screen">
    <section className="reports-unit">
      <span className="reports-unit-icon"><IonIcon icon={businessOutline} /></span>
      <div><small>Unidade Ativa</small><strong>Unidade Central Nassau</strong></div>
      <span className="reports-unit-switch" aria-hidden="true"><IonIcon icon={swapHorizontalOutline} /></span>
    </section>

    <section className="report-periods" aria-label="Período do relatório">
      {[['today', 'Hoje'], ['week', 'Últimos 7 dias'], ['month', 'Este Mês']].map(([value, label]) => (
        <button key={value} type="button" className={period === value ? 'selected' : ''} aria-pressed={period === value} onClick={() => setPeriod(value)}>
          {period === value && <i />} {label}
        </button>
      ))}
      <label className={`report-date-picker ${period === 'custom' ? 'selected' : ''}`} aria-label="Selecionar data personalizada">
        <IonIcon icon={calendarOutline} />
        <input type="date" aria-label="Selecionar data do relatório" value={customDate} onChange={(event) => { setCustomDate(event.target.value); setPeriod('custom') }} />
      </label>
    </section>

    <section className="report-metrics" aria-label="Indicadores do período">
      <article className="report-metric">
        <div><span>Atendimentos</span><IonIcon icon={peopleOutline} /></div>
        <strong>{reportIssued}</strong>
        <small className={attendanceChangeClass}><IonIcon icon={attendanceChangeClass ? trendingDownOutline : trendingUpOutline} /> {attendanceChange}</small>
      </article>
      <article className="report-metric">
        <div><span>TME (Espera)</span><IonIcon icon={timerOutline} /></div>
        <strong>{formatDuration(tme)}</strong>
        <small><IonIcon icon={timeOutline} /> {tme === null ? 'Sem chamadas registradas' : 'Média até a primeira chamada'}</small>
      </article>
      <article className="report-metric">
        <div><span>TMA (Consulta)</span><IonIcon icon={stopwatchOutline} /></div>
        <strong>{formatDuration(tma)}</strong>
        <small><IonIcon icon={timeOutline} /> {tma === null ? 'Sem atendimentos concluídos' : 'Média dos atendimentos concluídos'}</small>
      </article>
      <article className="report-metric">
        <div><span>Conclusão</span><IonIcon icon={checkmarkCircleOutline} /></div>
        <strong>{completionRate}<small>%</small></strong>
        <small><IonIcon icon={checkmarkCircleOutline} /> {reportAttended} de {reportIssued} concluídos</small>
      </article>
    </section>

    <section className="report-card flow-card">
      <div className="report-card-heading">
        <div><h2>Curva de Fluxo</h2><p>Volume de fichas emitidas por faixa</p></div>
        <span className="peak-badge"><i /> {peakBin.count ? `Pico ${peakBin.label}` : 'Sem pico'}</span>
      </div>
      <div className="flow-chart" role="img" aria-label="Gráfico de emissões por faixa de horário">
        {hourlyBins.map((bin) => <div className="flow-bar-column" key={bin.label}>
          <strong>{bin.count || ''}</strong>
          <div className={`flow-bar ${bin.count === maxHourlyCount && bin.count > 0 ? 'peak' : ''}`} style={{ height: `${Math.max(8, bin.count / maxHourlyCount * 100)}%` }} />
          <span>{bin.label}</span>
        </div>)}
      </div>
      <p className="flow-insight"><IonIcon icon={timeOutline} /> {peakBin.count ? `Maior movimento registrado às ${peakBin.label}.` : 'As emissões aparecerão aqui quando houver dados no período.'}</p>
    </section>

    <section className="report-card mix-card">
      <div className="report-card-heading"><div><h2>Mix de Atendimento</h2><p>Proporção por tipo de senha emitida</p></div><strong>{totalByType ? '100%' : '0%'}</strong></div>
      <div className="mix-bar" aria-label={`Distribuição dos ${totalByType} atendimentos por tipo`}>
        {countsByType.map((item) => <span key={item.type} className={`mix-segment ${item.type}`} style={{ width: `${totalByType ? item.count / totalByType * 100 : 0}%` }} />)}
      </div>
      <div className="mix-legend">
        {countsByType.map((item) => <div key={item.type}><i className={item.type} /><span>{TYPES[item.type].label}</span><strong>{totalByType ? Math.round(item.count / totalByType * 100) : 0}%</strong></div>)}
      </div>
    </section>

    <section className="reports-team">
      <div className="reports-team-heading"><h2><IonIcon icon={businessOutline} /> Equipe &amp; Guichês</h2><span>{activeDeskCount} em operação</span></div>
      {desks.length ? desks.map((desk) => {
        const deskCompleted = periodTickets.filter((ticket) => ticket.desk === desk.name && ticket.status === 'ATENDIDA')
        const deskAverage = meanDuration(deskCompleted, 'started_at', 'finished_at')
        return <article className="desk-card" key={desk.name}>
          <span className="desk-avatar"><IonIcon icon={personOutline} /></span>
          <div className="desk-info"><strong>{desk.name}</strong><span>{Array.from(desk.types).map((type) => TYPES[type]?.label || type).join(' · ')}</span></div>
          <span className={`desk-active ${desk.activeCount ? '' : 'inactive'}`}>{desk.activeCount ? 'Ativo' : 'No período'}</span>
          <div className="desk-stats"><span><IonIcon icon={documentTextOutline} /> {desk.count} senha(s) no período</span><span><IonIcon icon={timeOutline} /> TMA: {deskAverage === null ? '—' : formatDuration(deskAverage)}</span></div>
        </article>
      }) : <div className="desk-empty">Nenhum guichê com atendimento registrado no período selecionado.</div>}
    </section>

    <section className="report-actions">
      <button type="button" className="export-report" onClick={() => window.print()}><IonIcon icon={printOutline} /> Exportar PDF</button>
      <button type="button" className="report-alerts" onClick={() => setShowAlerts(true)}><IonIcon icon={notificationsOutline} /> Alertas{reportWaiting > 0 && <i />}</button>
    </section>
    <p className="report-refresh-note"><IonIcon icon={refreshOutline} /> Dados atualizados automaticamente a cada 60s</p>
    <IonAlert isOpen={showAlerts} header="Alertas operacionais" message={alertMessage} buttons={['OK']} onDidDismiss={() => setShowAlerts(false)} />
  </main>
}
