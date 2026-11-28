import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { IonAlert, IonApp, IonContent, IonFooter, IonHeader, IonIcon, IonLabel, IonNote, IonSegment, IonSegmentButton, IonTitle, IonToolbar } from '@ionic/react'
import { analyticsOutline, arrowForwardOutline, businessOutline, cardOutline, checkmarkCircleOutline, closeCircleOutline, desktopOutline, documentTextOutline, eyeOffOutline, eyeOutline, fingerPrintOutline, flashOutline, handRightOutline, headsetOutline, informationCircleOutline, leafOutline, lockClosedOutline, medicalOutline, megaphoneOutline, notificationsOutline, peopleOutline, personCircleOutline, personOutline, playCircleOutline, qrCodeOutline, refreshOutline, searchOutline, shieldCheckmarkOutline, ticketOutline, timeOutline, volumeHighOutline, volumeMuteOutline } from 'ionicons/icons'
import { api } from './services/api'
import Reports from './Reports'

const TYPES = { SP: { label: 'Prioritária', note: 'Atendimento preferencial · Lei 10.048', color: 'tertiary' }, SE: { label: 'Retirada de Laudos', note: 'Entrega de resultados físicos e impressão de vias', color: 'primary' }, SG: { label: 'Geral', note: 'Consultas eletivas, triagens de rotina e cadastro', color: 'success' } }
const KIOSK_SERVICES = [
  { type: 'SP', title: 'Prioritário', badge: 'Lei 10.048', detail: '60+, gestantes, lactantes, autistas e PCD', wait: '04', tone: 'priority' },
  { type: 'SG', title: 'Atendimento Geral', detail: 'Consultas eletivas, triagens de rotina e cadastro', wait: '11', tone: 'general' },
  { type: 'SE', title: 'Retirada de Laudos', badge: 'Fluxo Rápido', detail: 'Entrega de resultados físicos e impressão de vias', wait: '02', tone: 'results' }
]
const demoActiveCall = { id: '261126-SP042', type: 'SP', status: 'CHAMADA', issuedAt: '10:42', firstCallAt: '10:42', desk: 'Guichê 03', location: 'Térreo', patientName: 'MARIA S. O.', elapsedSeconds: 262 }
const initialCalls = []
const initial = []
const time = (value) => value ? new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value)) : '—'

function speakCall(ticket, isLastCall, audioContext) {
  if (typeof window === 'undefined') return
  if (audioContext) {
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(880, audioContext.currentTime)
    oscillator.frequency.setValueAtTime(1175, audioContext.currentTime + 0.18)
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.18, audioContext.currentTime + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.42)
    oscillator.connect(gain).connect(audioContext.destination)
    oscillator.start()
    oscillator.stop(audioContext.currentTime + 0.43)
  }
  if (!('speechSynthesis' in window)) return
  const priority = TYPES[ticket.type]?.label || ticket.type
  const prefix = isLastCall ? 'Atenção. Última chamada.' : 'Atenção.'
  const utterance = new SpeechSynthesisUtterance(`${prefix} Senha ${ticket.type} ${ticket.id.slice(-3)}. ${priority}. Dirija-se ao ${ticket.desk || 'Guichê 02'}.`)
  utterance.lang = 'pt-BR'
  utterance.rate = 0.85
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith('pt-br'))
  if (voice) utterance.voice = voice
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(utterance)
}

export default function App() {
  const [tab, setTab] = useState('login'); const [tickets, setTickets] = useState(initial); const [current, setCurrent] = useState(null); const [calls, setCalls] = useState(initialCalls); const [notice, setNotice] = useState('Sincronizando dados do atendimento...'); const [apiOnline, setApiOnline] = useState(false); const [busy, setBusy] = useState(false); const [attendanceStats, setAttendanceStats] = useState(null); const [soundEnabled, setSoundEnabled] = useState(true); const [patient, setPatient] = useState(() => { try { return JSON.parse(localStorage.getItem('nassau-patient') || 'null') } catch { return null } }); const audioContext = useRef(null); const speechUnlocked = useRef(false)
  const prepareAudio = useCallback(() => {
    if (typeof window === 'undefined') return null
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return null
    if (!audioContext.current) audioContext.current = new AudioContextClass()
    if (audioContext.current.state === 'suspended') audioContext.current.resume()
    return audioContext.current
  }, [])
  const unlockSpeech = useCallback(() => {
    const context = prepareAudio()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !speechUnlocked.current) {
      const unlock = new SpeechSynthesisUtterance(' ')
      unlock.volume = 0
      window.speechSynthesis.speak(unlock)
      speechUnlocked.current = true
    }
    return context
  }, [prepareAudio])
  const announce = useCallback((ticket, isLastCall = false) => { if (soundEnabled) speakCall(ticket, isLastCall, prepareAudio()) }, [prepareAudio, soundEnabled])
  const toViewTicket = (ticket) => ({ ...ticket, databaseId: ticket.id, id: ticket.code, issuedAt: time(ticket.issued_at), firstCallAt: time(ticket.first_called_at), secondCallAt: time(ticket.second_called_at), startedAt: time(ticket.started_at), finishedAt: time(ticket.finished_at) })
  const refresh = useCallback(async (updateNotice = true) => { try { const [apiTickets, apiCalls, dashboard] = await Promise.all([api.listTickets(), api.listRecentCalls(), api.getAttendanceDashboard()]); const viewTickets = apiTickets.map(toViewTicket); setTickets(viewTickets); setCalls(apiCalls.map(toViewTicket)); setAttendanceStats(dashboard); setCurrent(viewTickets.find((ticket) => ['CHAMADA', 'CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO'].includes(ticket.status)) || null); setApiOnline(true); if (updateNotice) setNotice(`${dashboard.waiting} senha(s) aguardando atendimento.`) } catch (error) { setApiOnline(false); setNotice(error.message || 'Não foi possível conectar à API.') } }, [])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { const timer = setInterval(() => refresh(false), 10_000); return () => clearInterval(timer) }, [refresh])
  const queues = useMemo(() => Object.fromEntries(Object.keys(TYPES).map((type) => [type, tickets.filter((t) => t.type === type && t.status === 'AGUARDANDO')])), [tickets])
  const run = async (action, success) => { setBusy(true); try { const ticket = await action(); await refresh(false); setNotice(success(toViewTicket(ticket))); return toViewTicket(ticket) } catch (error) { setNotice(error.message || 'Operação não concluída.'); return null } finally { setBusy(false) } }
  const issue = (type) => run(() => api.issueTicket(type), (ticket) => `Senha ${ticket.id} emitida. Aguarde a chamada no painel.`)
  const call = () => { unlockSpeech(); return current ? null : run(() => api.callNextTicket(), (ticket) => { announce(ticket); return `${ticket.id} chamada no ${ticket.desk}.` }) }
  const start = () => current && run(() => api.startAttendance(current.databaseId), (ticket) => `Atendimento da senha ${ticket.id} iniciado.`)
  const recall = () => { unlockSpeech(); return current && run(() => api.recallTicket(current.databaseId), (ticket) => { announce(ticket, true); return `Última chamada: ${ticket.id}.` }) }
  const finish = () => current && run(() => api.finishAttendance(current.databaseId), (ticket) => `Atendimento da senha ${ticket.id} finalizado.`)
  const absent = () => current && run(() => api.markAbsent(current.databaseId), (ticket) => `Senha ${ticket.id} marcada como não compareceu.`)
  const authenticated = (user) => { setPatient(user); localStorage.setItem('nassau-patient', JSON.stringify(user)); setNotice(`Olá, ${user.full_name}. Seu perfil está conectado.`); setTab('totem') }
  if (tab === 'login') return <IonApp><LoginScreen onStaffAccess={() => setTab('totem')} onAuthenticated={authenticated} patient={patient} /></IonApp>
  if (tab === 'painel') return <IonApp>
    <KioskHeader onProfile={() => setTab('login')} apiOnline={apiOnline} />
    <IonContent className="panel-content"><Panel calls={calls} current={current} soundOn={soundEnabled} onToggleSound={() => setSoundEnabled((value) => !value)} /></IonContent>
    <IonFooter className="kiosk-footer"><KioskNavigation tab={tab} onSelect={setTab} /></IonFooter>
  </IonApp>
  if (tab === 'totem') return <IonApp>
    <KioskHeader onProfile={() => setTab('login')} apiOnline={apiOnline} />
    <IonContent className="kiosk-content"><Totem issue={issue} queues={queues} notice={notice} disabled={busy || !apiOnline} /></IonContent>
    <IonFooter className="kiosk-footer"><KioskNavigation tab={tab} onSelect={setTab} /></IonFooter>
  </IonApp>
  if (tab === 'relatorios') return <IonApp>
    <KioskHeader onProfile={() => setTab('login')} apiOnline={apiOnline} />
    <IonContent className="reports-content">
      <Reports tickets={tickets} refresh={refresh} />
    </IonContent>
    <IonFooter className="kiosk-footer"><KioskNavigation tab={tab} onSelect={setTab} /></IonFooter>
  </IonApp>
  if (tab === 'atender') return <IonApp>
    <KioskHeader onProfile={() => setTab('login')} apiOnline={apiOnline} />
    <IonContent className="attendance-content">
      <Attendance queues={queues} tickets={tickets} stats={attendanceStats} current={current} call={call} start={start} recall={recall} finish={finish} absent={absent} notice={notice} disabled={busy || !apiOnline} apiOnline={apiOnline} />
    </IonContent>
    <IonFooter className="kiosk-footer"><KioskNavigation tab={tab} onSelect={setTab} /></IonFooter>
  </IonApp>
  return <IonApp><IonHeader><IonToolbar color="light"><IonTitle><b>Nassau</b> Tickets <IonNote color={apiOnline ? 'success' : 'danger'}>● {apiOnline ? 'API conectada' : 'API indisponível'}</IonNote></IonTitle></IonToolbar><IonToolbar color="light"><IonSegment value={tab} onIonChange={(e) => setTab(e.detail.value)} scrollable><Segment value="login" icon={personOutline} label="Paciente"/><Segment value="totem" icon={ticketOutline} label="Totem"/><Segment value="painel" icon={peopleOutline} label="Painel"/><Segment value="atender" icon={personOutline} label="Atender"/><Segment value="relatorios" icon={documentTextOutline} label="Relatórios"/></IonSegment></IonToolbar></IonHeader><IonContent className="ion-padding">{tab === 'relatorios' && <Reports tickets={tickets}/>}</IonContent></IonApp>
}
function Segment({ value, icon, label }) { return <IonSegmentButton value={value}><IonIcon icon={icon}/><IonLabel>{label}</IonLabel></IonSegmentButton> }
function KioskNavigation({ tab, onSelect }) {
  const items = [{ value: 'totem', label: 'Totem', icon: ticketOutline }, { value: 'painel', label: 'Painel', icon: desktopOutline }, { value: 'atender', label: 'Atender', icon: headsetOutline }, { value: 'relatorios', label: 'Relatórios', icon: analyticsOutline }]
  return <nav className="kiosk-navigation" aria-label="Navegação principal">{items.map((item) => <button key={item.value} type="button" className={tab === item.value ? 'active' : ''} aria-current={tab === item.value ? 'page' : undefined} onClick={() => onSelect(item.value)}><IonIcon icon={item.icon} /><span>{item.label}</span></button>)}</nav>
}
function KioskHeader({ onProfile, apiOnline }) {
  return <IonHeader className="kiosk-header">
    <IonToolbar>
      <div className="kiosk-brand">
        <div className="kiosk-brand-icon"><IonIcon icon={ticketOutline} /></div>
        <div><strong>Nassau Tickets</strong><span><i /> {apiOnline ? 'API conectada' : 'API indisponível'} · Laboratório</span></div>
        <button type="button" className="kiosk-profile" aria-label="Acessar portal do paciente" onClick={onProfile}><IonIcon icon={personCircleOutline} /></button>
      </div>
    </IonToolbar>
  </IonHeader>
}
function Totem({ issue, queues, notice, disabled }) {
  const [selectedType, setSelectedType] = useState(null)
  const [issuedTicket, setIssuedTicket] = useState(null)
  const [patientIdentifier, setPatientIdentifier] = useState('')
  const [alert, setAlert] = useState('')
  const updatePatientIdentifier = (value) => {
    const digits = (value || '').replace(/\D/g, '').slice(0, 15)
    if (digits.length > 11) {
      setPatientIdentifier(digits)
      return
    }
    setPatientIdentifier(digits.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2'))
  }
  const confirmIssue = async (type) => {
    const ticket = await issue(type)
    if (ticket) setIssuedTicket(ticket)
  }
  return <main className="kiosk-screen">
    <section className="kiosk-welcome">
      <span className="unit-tag"><IonIcon icon={businessOutline} /> Unidade Central · Recepção A</span>
      <h1>Olá! Como podemos ajudar?</h1>
      <p>Selecione o serviço para retirar sua senha digital ou impressa.</p>
    </section>

    <section className="identification-card">
      <div className="identification-heading">
        <span className="section-icon"><IonIcon icon={cardOutline} /></span>
        <strong>Identificação Rápida</strong>
        <span className="optional-tag">Opcional</span>
      </div>
      <p>Insira seu CPF ou convênio para associar seus pedidos automaticamente ao ticket.</p>
      <div className="identification-row">
        <IonIcon icon={fingerPrintOutline} aria-hidden="true" />
        <input aria-label="CPF ou carteirinha do convênio" value={patientIdentifier} onChange={(event) => updatePatientIdentifier(event.target.value)} placeholder="CPF ou Carteirinha" inputMode="numeric" />
        <button type="button" aria-label="Ler QR Code" onClick={() => setAlert('A leitura de QR Code será habilitada quando a câmera do totem estiver integrada.')}><IonIcon icon={qrCodeOutline} /></button>
      </div>
    </section>

    <section className="service-list" aria-label="Serviços disponíveis">
      {KIOSK_SERVICES.map((service) => {
        const info = TYPES[service.type]
        const estimatedWait = String(Number(service.wait) + Math.max(0, queues[service.type].length - 1) * 4).padStart(2, '0')
        return <article className={`service-card ${service.tone}`} key={service.type}>
          <div className="service-heading">
            <div className="service-code">{service.type}</div>
            <div className="service-description">
              <div className="service-title-row"><h2>{service.title}</h2>{service.badge && <span className={`service-badge ${service.tone}`}><IonIcon icon={service.type === 'CO' ? timeOutline : service.type === 'SE' ? flashOutline : handRightOutline} /> {service.badge}</span>}</div>
              <p>{service.detail}</p>
            </div>
          </div>
          <div className="service-actions">
            <span className="wait-tag"><IonIcon icon={service.type === 'SE' ? flashOutline : timeOutline} /> Espera: ~{estimatedWait} min</span>
            <button type="button" className="issue-button" disabled={disabled} onClick={() => setSelectedType(service.type)}>Emitir Senha {service.type}<IonIcon icon={arrowForwardOutline} /></button>
          </div>
          <IonAlert isOpen={selectedType === service.type} header={`${service.type} · ${info.label}`} message={info.note} buttons={[{ text: 'Cancelar', role: 'cancel' }, { text: 'Confirmar', handler: () => confirmIssue(service.type) }]} onDidDismiss={() => setSelectedType(null)} />
        </article>
      })}
    </section>

    <section className="assistant-card">
      <div className="assistant-avatar"><IonIcon icon={medicalOutline} /></div>
      <div><strong><i /> Posso Ajudar?</strong><p>Dúvidas com seu pedido médico ou preparo?</p><button type="button" onClick={() => setAlert('A chamada do assistente de triagem ainda não está integrada.')}>Chamar assistente de triagem <IonIcon icon={headsetOutline} /></button></div>
    </section>

    <section className="kiosk-status">
      <div className="status-line"><span><i /> Totem #03 · Impressora OK</span><span>Sincronizado há 1m</span></div>
      <button type="button" onClick={() => setAlert('A solicitação de ajuda presencial ainda não está conectada à recepção.')}><IonIcon icon={handRightOutline} /> Preciso de Ajuda Presencial</button>
    </section>

    <p className="notice">{notice}</p>
    <IonAlert isOpen={!!issuedTicket} header={issuedTicket ? `Senha ${issuedTicket.id} emitida` : ''} message={issuedTicket ? `${TYPES[issuedTicket.type].label}. Aguarde a chamada no painel.` : ''} buttons={['OK']} onDidDismiss={() => setIssuedTicket(null)} />
    <IonAlert isOpen={!!alert} message={alert} buttons={['OK']} onDidDismiss={() => setAlert('')} />
  </main>
}
function Panel({ calls, current, soundOn, onToggleSound }) {
  const [elapsed, setElapsed] = useState(current?.elapsedSeconds || 0)
  const [vibrationOn, setVibrationOn] = useState(false)
  const [alert, setAlert] = useState('')
  const active = current?.status === 'ATENDIDA' ? null : current
  const recent = calls.filter((ticket) => ticket.id !== active?.id).slice(0, 3)
  const category = { SP: 'Prioridade Legal · Exames Laboratoriais', SG: 'Atendimento Geral', SE: 'Entrega de Laudos', CO: 'Sangue & Curva' }
  const statusLabel = { CHAMADA: '1º Chamado', CHAMADA_NOVAMENTE: 'Última chamada', EM_ATENDIMENTO: 'Em atendimento', ATENDIDA: 'Finalizado', COLETA_INICIADA: 'Coleta iniciada' }
  const isLastCall = active?.status === 'CHAMADA_NOVAMENTE'

  useEffect(() => {
    setElapsed(current?.elapsedSeconds || 0)
    if (!active) return undefined
    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000)
    return () => clearInterval(timer)
  }, [active?.id])

  const displayTime = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`
  const setVibration = () => {
    const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
    if (!vibrationOn && canVibrate) navigator.vibrate([120, 60, 120])
    if (vibrationOn && canVibrate) navigator.vibrate(0)
    setVibrationOn(!vibrationOn)
  }

  return <main className="panel-screen">
    <section className="panel-unit-status">
      <div className="panel-unit-copy"><i /><div><strong>Unidade Nassau Central</strong><span>Painel Geral · Térreo</span></div></div>
      <time>{displayTime}</time>
      <button type="button" aria-label={soundOn ? 'Desativar som' : 'Ativar som'} onClick={onToggleSound}><IonIcon icon={soundOn ? volumeHighOutline : volumeMuteOutline} /></button>
    </section>

    <section className="current-call-card">
      <div className="call-card-top">
        <span className="current-call-label"><IonIcon icon={notificationsOutline} /> {isLastCall ? 'ÚLTIMA CHAMADA' : 'CHAMADA ATUAL'}</span>
        <span className="call-time"><IonIcon icon={timeOutline} /> {active ? 'Agora mesmo' : 'Aguardando chamada'}</span>
      </div>
      <div className="called-ticket">
        <span>SENHA CHAMADA</span>
        <strong>{active ? `${active.type} – ${active.id.slice(-3)}` : '—'}</strong>
        {active && <span className="category-tag"><IonIcon icon={informationCircleOutline} /> {category[active.type]}</span>}
      </div>
      {active ? <div className="direction-card">
        <span className="direction-icon"><IonIcon icon={businessOutline} /></span>
        <span><small>DIRIJA-SE AO</small><strong>{active.desk || 'GUICHÊ 03'} · {(active.location || 'TÉRREO').toUpperCase()}</strong><small>Triagem e Abertura de Protocolo</small></span>
        <IonIcon className="direction-arrow" icon={arrowForwardOutline} />
      </div> : <p className="panel-empty">Você será avisado quando sua senha for chamada.</p>}
      <div className="called-patient"><span><IonIcon icon={personOutline} /> Paciente: <b>{active?.patientName || 'Identificação não informada'}</b></span>{active && <strong><i /> {isLastCall ? 'ÚLTIMA CHAMADA' : statusLabel[active.status] || 'Chamado'}</strong>}</div>
    </section>

    <section className="recent-calls">
      <div className="panel-section-heading"><h2><IonIcon icon={timeOutline} /> Últimas Chamadas</h2><span>Tempo real</span></div>
      {recent.map((ticket) => <article className="recent-call-card" key={ticket.id}>
        <span className={`recent-ticket ${ticket.type}`}>{ticket.type}-{ticket.id.slice(-3)}</span>
        <div className="recent-call-info"><strong>{ticket.desk || 'Guichê 02'}</strong><span>{TYPES[ticket.type]?.label || 'Atendimento'}</span></div>
        <div className="recent-call-meta"><time>{ticket.finishedAt || ticket.firstCallAt || ticket.issuedAt}</time><span className={ticket.status === 'ATENDIDA' ? 'finished' : ''}>{statusLabel[ticket.status] || ticket.status}</span></div>
      </article>)}
      {!recent.length && <div className="recent-call-card empty-recent">As chamadas anteriores aparecerão aqui.</div>}
    </section>

    <section className="mobile-results-card">
      <div className="results-heading">
        <span className="results-icon"><IonIcon icon={notificationsOutline} /></span>
        <div><div><h2>Resultados no Celular</h2><span className="active-tag">Ativo</span></div><p>Notificação via WhatsApp confirmada para o número cadastrado na recepção. Você pode aguardar com tranquilidade.</p></div>
      </div>
      <div className="fasting-tip"><IonIcon icon={informationCircleOutline} /><span><b>Dica de Jejum:</b> Água em pequenas quantidades não quebra o jejum clínico antes da coleta.</span></div>
      <div className="results-actions">
        <button type="button" onClick={setVibration}><IonIcon icon={notificationsOutline} /> {vibrationOn ? 'Desativar Alerta Vibratório' : 'Ativar Alerta Vibratório'}</button>
        <button type="button" className="qr-button" aria-label="Ver QR Code" onClick={() => setAlert('O QR Code da senha estará disponível quando o serviço de atendimento for integrado.')}><IonIcon icon={qrCodeOutline} /></button>
      </div>
    </section>

    <div className="panel-footer-note"><span><IonIcon icon={medicalOutline} /> Triagem Nassau · Setor A</span><span>Tempo médio: 4 min</span></div>
    <IonAlert isOpen={!!alert} message={alert} buttons={['OK']} onDidDismiss={() => setAlert('')} />
  </main>
}
function Attendance({ queues, tickets, stats, current, call, start, recall, finish, absent, notice, disabled, apiOnline }) {
  const [elapsed, setElapsed] = useState(0)
  const [confirmAbsent, setConfirmAbsent] = useState(false)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const startedAt = current?.started_at || current?.first_called_at || current?.issued_at
  const canStart = current && ['CHAMADA', 'CHAMADA_NOVAMENTE'].includes(current.status)
  const canRecall = current?.status === 'CHAMADA'
  const canMarkAbsent = current && ['CHAMADA', 'CHAMADA_NOVAMENTE'].includes(current.status)
  const waiting = Object.values(queues).flat()
  const today = new Date().toDateString()
  const attendedToday = tickets.filter((ticket) => ticket.status === 'ATENDIDA' && ticket.finished_at && new Date(ticket.finished_at).toDateString() === today)
  const durations = attendedToday
    .filter((ticket) => ticket.started_at)
    .map((ticket) => new Date(ticket.finished_at) - new Date(ticket.started_at))
    .filter((duration) => Number.isFinite(duration) && duration >= 0)
  const waitDurations = waiting
    .map((ticket) => Date.now() - new Date(ticket.issued_at).getTime())
    .filter((duration) => Number.isFinite(duration) && duration >= 0)
  const averageMinutes = durations.length ? Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length / 60000) : null
  const averageWait = waitDurations.length ? Math.round(waitDurations.reduce((sum, duration) => sum + duration, 0) / waitDurations.length / 60000) : 0
  const queueTotals = Object.fromEntries((stats?.queues || []).map((queue) => [queue.type, queue.waiting]))
  const displayedWait = stats?.average_wait_seconds == null ? averageWait : Math.round(stats.average_wait_seconds / 60)
  const displayedAttended = stats?.attended_today ?? attendedToday.length
  const displayedServiceSeconds = stats?.average_service_seconds
  const displayedTma = displayedServiceSeconds == null ? (averageMinutes === null ? '—' : `${String(Math.floor(averageMinutes / 60)).padStart(2, '0')}:${String(averageMinutes % 60).padStart(2, '0')}`) : `${String(Math.floor(displayedServiceSeconds / 3600)).padStart(2, '0')}:${String(Math.floor(displayedServiceSeconds % 3600 / 60)).padStart(2, '0')}`
  const displayTime = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`
  const statusLabel = current?.status === 'EM_ATENDIMENTO' ? 'Em Atendimento' : current ? 'Aguardando paciente' : 'Disponível'
  const statusTone = current?.status === 'EM_ATENDIMENTO' ? 'in-service' : current ? 'called' : 'ready'
  const ticketNumber = current?.id ? `${current.type}–${current.id.slice(-3)}` : '—'
  const patientStatus = current ? current.status.replaceAll('_', ' ') : 'Aguardando próxima chamada'

  useEffect(() => {
    if (!startedAt) {
      setElapsed(0)
      return undefined
    }
    const updateElapsed = () => setElapsed(Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)))
    updateElapsed()
    const timer = setInterval(updateElapsed, 1000)
    return () => clearInterval(timer)
  }, [startedAt])

  return <main className="attendance-screen">
    <section className="attendant-card">
      <div className="attendant-avatar"><IonIcon icon={medicalOutline} /></div>
      <div className="attendant-info"><strong>{current?.desk || 'Guichê 02'}</strong><span><IonIcon icon={businessOutline} /> Triagem Geral</span></div>
      <span className={`attendance-status ${statusTone}`}><i />{statusLabel}</span>
    </section>

    <button className="call-next-button" type="button" onClick={call} disabled={disabled || !!current || waiting.length === 0}>
      <span className="call-next-icon"><IonIcon icon={megaphoneOutline} /></span>
      <span>Chamar Próxima Senha</span>
      <span className="call-next-types">SP / SG</span>
    </button>

    <section className="attendance-actions" aria-label="Ações do atendimento">
      <button type="button" onClick={recall} disabled={disabled || !canRecall}><IonIcon icon={refreshOutline} /><span>Rechamar</span></button>
      <button type="button" className="start-action" onClick={start} disabled={disabled || !canStart}><IonIcon icon={playCircleOutline} /><span>Iniciar</span></button>
      <button type="button" className="finish-action" onClick={() => setConfirmFinish(true)} disabled={disabled || current?.status !== 'EM_ATENDIMENTO'}><IonIcon icon={checkmarkCircleOutline} /><span>Concluir</span></button>
      <button type="button" className="absent-action" onClick={() => setConfirmAbsent(true)} disabled={disabled || !canMarkAbsent}><IonIcon icon={closeCircleOutline} /><span>Ausente</span></button>
    </section>

    <section className="active-ticket-card">
      <div className="active-ticket-summary">
        <div className={`active-ticket-number ${current?.type || 'empty'}`}>{ticketNumber}</div>
        <div className="ticket-category"><span>Categoria</span><strong>{current ? TYPES[current.type]?.label : 'Nenhuma senha chamada'}</strong><small>{current ? `Emitida às ${time(current.issued_at)}` : 'Chame a próxima pessoa da fila'}</small></div>
        <div className="ticket-timer"><IonIcon icon={timeOutline} /><strong>{current ? displayTime : '—'}</strong></div>
      </div>
      <div className="ticket-patient">
        <div className="ticket-patient-heading">
          <strong>{current ? 'Dados do atendimento' : 'Atendimento atual'}</strong>
          {current && <span>{current.id}</span>}
        </div>
        <p>{current ? `${TYPES[current.type]?.label || 'Atendimento'} · ${patientStatus}` : 'Os dados da senha serão exibidos após a chamada.'}</p>
        <div className="ticket-meta"><span><IonIcon icon={shieldCheckmarkOutline} /> {current?.desk || 'Guichê 02'}</span><span>{current?.started_at ? `Iniciado às ${time(current.started_at)}` : current?.first_called_at ? `Chamado às ${time(current.first_called_at)}` : 'Pronto para atender'}</span></div>
      </div>
      <div className="triage-heading"><strong>FLUXO DE ATENDIMENTO</strong><span>{current ? (current.status === 'EM_ATENDIMENTO' ? 'Em andamento' : 'Aguardando início') : 'Pronto'}</span></div>
      <div className="triage-row"><IonIcon icon={checkmarkCircleOutline} /><div><strong>Prioridade da fila</strong><span>SP → SE → SG</span></div></div>
      <div className="triage-row"><IonIcon icon={checkmarkCircleOutline} /><div><strong>Unidade e guichê</strong><span>{current?.desk || 'Guichê 02'} · Triagem Geral</span></div></div>
      <div className="triage-row"><IonIcon icon={current ? checkmarkCircleOutline : timeOutline} /><div><strong>Status da senha</strong><span>{patientStatus}</span></div></div>
    </section>

    <section className="unit-queue-card">
      <div className="unit-queue-heading"><h2><IonIcon icon={peopleOutline} /> Fila da Unidade</h2><span>Tempo médio na fila: {displayedWait} min</span></div>
      <div className="unit-queue-stats">
        <div><span>Todos</span><strong>{waiting.length}</strong></div>
        <div className="priority"><span>SP (Pref.)</span><strong>{queueTotals.SP ?? queues.SP.length}</strong></div>
        <div><span>SG (Geral)</span><strong>{queueTotals.SG ?? queues.SG.length}</strong></div>
        <div><span>SE (Exames)</span><strong>{queueTotals.SE ?? queues.SE.length}</strong></div>
      </div>
    </section>

    <section className="attendant-metrics">
      <div><span className="metric-icon"><IonIcon icon={handRightOutline} /></span><strong>{displayedAttended}</strong><span>Atendidos hoje</span></div>
      <i />
      <div><span className="metric-icon timer"><IonIcon icon={timeOutline} /></span><strong>{displayedTma}</strong><span>TMA Médio</span></div>
    </section>
    <p className="attendance-notice" role="status">{apiOnline ? notice : 'API indisponível. Reconecte para realizar ações de atendimento.'}</p>

    <IonAlert isOpen={confirmAbsent} header="Marcar senha como ausente?" message={current ? `A senha ${current.id} será registrada como não compareceu.` : ''} buttons={[{ text: 'Cancelar', role: 'cancel' }, { text: 'Confirmar', handler: absent }]} onDidDismiss={() => setConfirmAbsent(false)} />
    <IonAlert isOpen={confirmFinish} header="Concluir atendimento?" message={current ? `Finalizar o atendimento da senha ${current.id}?` : ''} buttons={[{ text: 'Cancelar', role: 'cancel' }, { text: 'Concluir', handler: finish }]} onDidDismiss={() => setConfirmFinish(false)} />
  </main>
}
function LegacyLoginScreen({ onStaffAccess }) {
  const [method, setMethod] = useState('cpf')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [alert, setAlert] = useState('')

  const updateIdentifier = (value) => {
    if (method === 'cpf') {
      const digits = (value || '').replace(/\D/g, '').slice(0, 15)
      if (digits.length > 11) {
        setIdentifier(digits)
        return
      }
      const formatted = digits.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2')
      setIdentifier(formatted)
      return
    }
    setIdentifier(value || '')
  }

  const submit = () => {
    if (!identifier.trim() || !password.trim()) {
      setAlert('Preencha seu documento e sua senha para continuar.')
      return
    }
    setAlert('O serviço de autenticação ainda não está conectado ao aplicativo.')
  }

  const comingSoon = () => setAlert('Este recurso estará disponível quando a integração for configurada.')

  return <IonContent fullscreen className="login-content">
    <main className="patient-login">
      <header className="login-brand">
        <span className="portal-badge">Portal do<br />Paciente</span>
        <div className="brand-card">
          <IonIcon icon={leafOutline} aria-hidden="true" />
          <span><b>VITALABS</b><small>CLINICAL LABORATORY</small></span>
        </div>
      </header>

      <section className="login-intro">
        <h1>Bem-vindo de volta!</h1>
        <p>Acesse seus exames, senhas de atendimento e histórico clínico.</p>
      </section>

      <form className="login-card" aria-label="Acessar conta" onSubmit={(event) => { event.preventDefault(); submit() }}>
        <div className="login-methods" role="tablist" aria-label="Tipo de acesso">
          <button type="button" className={method === 'cpf' ? 'selected' : ''} onClick={() => { setMethod('cpf'); setIdentifier('') }} role="tab" aria-selected={method === 'cpf'}>
            <IonIcon icon={cardOutline} aria-hidden="true" /> CPF / SUS
          </button>
          <button type="button" className={method === 'ticket' ? 'selected' : ''} onClick={() => { setMethod('ticket'); setIdentifier('') }} role="tab" aria-selected={method === 'ticket'}>
            <IonIcon icon={ticketOutline} aria-hidden="true" /> Código / Ticket
          </button>
        </div>

        <div className="login-field">
          <label htmlFor="patient-identifier">{method === 'cpf' ? 'CPF ou Cartão Nacional de Saúde (SUS)' : 'Código de acesso ou ticket'}</label>
          <div className="login-input">
            <IonIcon icon={personOutline} aria-hidden="true" />
            <input id="patient-identifier" value={identifier} onChange={(event) => updateIdentifier(event.target.value)} placeholder={method === 'cpf' ? '000.000.000-00' : 'Digite seu código'} inputMode={method === 'cpf' ? 'numeric' : 'text'} autoComplete="username" />
          </div>
        </div>

        <div className="login-field">
          <div className="field-heading">
            <label htmlFor="patient-password">Senha de Acesso</label>
            <button type="button" className="text-action" onClick={comingSoon}>Esqueceu a senha?</button>
          </div>
          <div className="login-input">
            <IonIcon icon={lockClosedOutline} aria-hidden="true" />
            <input id="patient-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Senha de 6 dígitos" inputMode="numeric" maxLength={6} autoComplete="current-password" />
            <button type="button" className="visibility-button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
              <IonIcon icon={showPassword ? eyeOffOutline : eyeOutline} />
            </button>
          </div>
        </div>

        <label className="remember-option">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
          <span>Lembrar meu acesso neste dispositivo</span>
        </label>

        <button type="submit" className="login-submit">Entrar na Minha Conta <IonIcon icon={arrowForwardOutline} aria-hidden="true" /></button>

        <div className="login-divider"><span>OU CONTINUE COM</span></div>
        <div className="alternate-login">
          <button type="button" onClick={comingSoon}><IonIcon icon={fingerPrintOutline} aria-hidden="true" /> Biometria</button>
          <button type="button" onClick={comingSoon}><IonIcon icon={businessOutline} aria-hidden="true" /> Gov.br</button>
        </div>
      </form>

      <section className="queue-card">
        <div className="queue-icon"><IonIcon icon={notificationsOutline} aria-hidden="true" /></div>
        <div className="queue-copy">
          <h2>Retirou senha na unidade?</h2>
          <p>Acompanhe sua chamada para triagem ou coleta em tempo real sem precisar de senha ou cadastro prévio.</p>
          <button type="button" onClick={comingSoon}><IonIcon icon={searchOutline} aria-hidden="true" /> Consultar Fila sem Login</button>
        </div>
      </section>

      <p className="register-prompt">Primeiro acesso? <button type="button" onClick={comingSoon}>Cadastre-se aqui</button></p>
      <button type="button" className="support-pill" onClick={comingSoon}><IonIcon icon={headsetOutline} aria-hidden="true" /> Dúvidas no acesso? Fale com a Recepção Nassau</button>
      <button type="button" className="staff-access" onClick={onStaffAccess}>Acesso da equipe</button>
      <IonAlert isOpen={!!alert} message={alert} buttons={['OK']} onDidDismiss={() => setAlert('')} />
    </main>
  </IonContent>
}

function LoginScreen({ onStaffAccess, onAuthenticated, patient }) {
  const [mode, setMode] = useState('login')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [alert, setAlert] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (!email.trim() || !password) return setAlert('Informe seu e-mail e sua senha para continuar.')
    if (mode === 'register' && fullName.trim().length < 3) return setAlert('Informe seu nome completo.')
    setSubmitting(true)
    try {
      const user = mode === 'register'
        ? await api.registerUser({ full_name: fullName.trim(), email: email.trim(), password })
        : await api.loginUser({ email: email.trim(), password })
      onAuthenticated(user)
    } catch (error) {
      setAlert(error.message || 'Não foi possível concluir o acesso.')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleMode = () => { setMode((value) => value === 'login' ? 'register' : 'login'); setAlert('') }
  return <IonContent fullscreen className="login-content"><main className="patient-login">
    <header className="login-brand"><span className="portal-badge">Portal do<br />Paciente</span><div className="brand-card"><IonIcon icon={leafOutline} aria-hidden="true" /><span><b>VITALABS</b><small>CLINICAL LABORATORY</small></span></div></header>
    <section className="login-intro"><h1>{mode === 'register' ? 'Crie seu perfil' : patient ? `Olá, ${patient.full_name}!` : 'Bem-vindo de volta!'}</h1><p>{mode === 'register' ? 'Cadastre seus dados para acompanhar seus atendimentos.' : 'Entre com seu e-mail para acessar o Portal do Paciente.'}</p></section>
    <form className="login-card" aria-label={mode === 'register' ? 'Criar perfil' : 'Acessar conta'} onSubmit={submit}>
      {mode === 'register' && <div className="login-field"><label htmlFor="patient-name">Nome completo</label><div className="login-input"><IonIcon icon={personOutline} aria-hidden="true" /><input id="patient-name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Digite seu nome completo" autoComplete="name" /></div></div>}
      <div className="login-field"><label htmlFor="patient-email">E-mail</label><div className="login-input"><IonIcon icon={personOutline} aria-hidden="true" /><input id="patient-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@email.com" autoComplete="email" /></div></div>
      <div className="login-field"><div className="field-heading"><label htmlFor="patient-password">Senha</label>{mode === 'login' && <button type="button" className="text-action" onClick={() => setAlert('Para alterar a senha, procure a recepção.')}>Esqueceu a senha?</button>}</div><div className="login-input"><IonIcon icon={lockClosedOutline} aria-hidden="true" /><input id="patient-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" minLength={6} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /><button type="button" className="visibility-button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}><IonIcon icon={showPassword ? eyeOffOutline : eyeOutline} /></button></div></div>
      <button type="submit" className="login-submit" disabled={submitting}>{submitting ? 'Aguarde...' : mode === 'register' ? 'Criar perfil e entrar' : 'Entrar na Minha Conta'} <IonIcon icon={arrowForwardOutline} aria-hidden="true" /></button>
      <p className="register-prompt">{mode === 'register' ? 'Já possui perfil?' : 'Primeiro acesso?'} <button type="button" onClick={toggleMode}>{mode === 'register' ? 'Entrar' : 'Cadastre-se aqui'}</button></p>
    </form>
    <section className="queue-card"><div className="queue-icon"><IonIcon icon={notificationsOutline} aria-hidden="true" /></div><div className="queue-copy"><h2>Retirou senha na unidade?</h2><p>Você pode acompanhar a chamada no painel sem fazer login.</p></div></section>
    <button type="button" className="staff-access" onClick={onStaffAccess}>Acesso da equipe</button><IonAlert isOpen={!!alert} message={alert} buttons={['OK']} onDidDismiss={() => setAlert('')} />
  </main></IonContent>
}
