'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { callAIAgent, type AIAgentResponse } from '@/lib/aiAgent'
import { FiPlus, FiSend, FiEdit, FiTrash, FiSearch, FiDownload, FiArrowLeft, FiFile, FiCalendar, FiMail, FiClock, FiChevronDown, FiChevronUp, FiCheck, FiX, FiLayout, FiList, FiGrid, FiCopy, FiSave, FiRefreshCw, FiUser, FiFileText } from 'react-icons/fi'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

// --- Constants ---
const ORCHESTRATOR_ID = '6999a6b33932d6fc00e7dad6'
const DELIVERY_AGENT_ID = '6999a6b37516db2737c6203e'

const AGENTS = [
  { id: ORCHESTRATOR_ID, name: 'Proposal Orchestrator', role: 'Manager - coordinates all sub-agents' },
  { id: '6999a6967516db2737c62026', name: 'Email Context Agent', role: 'Extracts context from Gmail threads' },
  { id: '6999a69788f9f4bb6b8e22c1', name: 'Calendar Context Agent', role: 'Extracts timelines from Google Calendar' },
  { id: '6999a67a3932d6fc00e7dac6', name: 'Proposal Writer Agent', role: 'Generates structured proposal content' },
  { id: DELIVERY_AGENT_ID, name: 'Proposal Delivery Agent', role: 'Sends proposals via Gmail' },
]

const THEME_VARS = {
  '--background': '0 0% 100%',
  '--foreground': '222 47% 11%',
  '--card': '0 0% 98%',
  '--card-foreground': '222 47% 11%',
  '--primary': '222 47% 11%',
  '--primary-foreground': '210 40% 98%',
  '--secondary': '210 40% 96%',
  '--secondary-foreground': '222 47% 11%',
  '--accent': '210 40% 92%',
  '--accent-foreground': '222 47% 11%',
  '--destructive': '0 84% 60%',
  '--muted': '210 40% 94%',
  '--muted-foreground': '215 16% 47%',
  '--border': '214 32% 91%',
  '--input': '214 32% 85%',
  '--ring': '222 47% 11%',
  '--radius': '0.875rem',
} as React.CSSProperties

// --- Types ---
interface ProposalTemplate {
  id: string
  name: string
  description: string
  sections: {
    executiveSummary: string
    architecture: string
    pricing: string
    timeline: string
  }
  lastUsed: string
}

interface ProposalData {
  proposal_title?: string
  client_name?: string
  executive_summary?: string
  technical_architecture?: string
  pricing_breakdown?: string
  timeline?: string
  assumptions?: string
  next_steps?: string
  email_context_summary?: string
  calendar_context_summary?: string
  status?: string
}

interface ProposalItem {
  id: string
  clientName: string
  projectName: string
  status: 'Draft' | 'Sent' | 'Approved'
  createdAt: string
  proposalData: ProposalData
  emailKeywords: string
  template: string
  artifactFiles: Array<{ file_url: string; name?: string; format_type?: string }>
}

interface DeliveryResult {
  delivery_status?: string
  recipient_email?: string
  subject?: string
  sent_at?: string
  message_id?: string
  error_details?: string
}

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 text-foreground">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-foreground">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-foreground/90">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-foreground/90">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-foreground/90 leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Default Templates ---
const DEFAULT_TEMPLATES: ProposalTemplate[] = [
  {
    id: 'tpl-1',
    name: 'Standard Technical Proposal',
    description: 'Comprehensive technical proposal with full architecture, pricing, and timeline sections.',
    sections: {
      executiveSummary: 'Provide a concise overview of the proposed solution, key benefits, and expected ROI for {client_name}.',
      architecture: 'Detail the complete technical architecture including infrastructure, technology stack, integrations, and scalability considerations.',
      pricing: 'Break down costs by phase: discovery, development, testing, deployment, and ongoing maintenance. Include optional add-ons.',
      timeline: 'Create a phased timeline with milestones, deliverables, and dependencies. Include buffer for revisions.',
    },
    lastUsed: '2026-02-18',
  },
  {
    id: 'tpl-2',
    name: 'Quick Estimate',
    description: 'Lightweight proposal focused on budget estimation and high-level scope.',
    sections: {
      executiveSummary: 'Brief summary of the engagement scope and estimated investment for {client_name}.',
      architecture: 'High-level architecture overview with key technology choices.',
      pricing: 'Provide a range estimate with T-shirt sizing (S/M/L/XL) for each workstream.',
      timeline: 'Estimated delivery timeline with key milestones only.',
    },
    lastUsed: '2026-02-15',
  },
  {
    id: 'tpl-3',
    name: 'Enterprise Solution',
    description: 'Enterprise-grade proposal with governance, compliance, and SLA sections.',
    sections: {
      executiveSummary: 'Executive briefing covering business case, strategic alignment, and enterprise value proposition for {client_name}.',
      architecture: 'Enterprise architecture including security layers, compliance frameworks, disaster recovery, and governance model.',
      pricing: 'Enterprise pricing model with licensing, professional services, managed services, and volume discounts.',
      timeline: 'Enterprise delivery roadmap with governance gates, compliance checkpoints, and change advisory board reviews.',
    },
    lastUsed: '2026-02-10',
  },
]

// --- Sample Data ---
const SAMPLE_PROPOSALS: ProposalItem[] = [
  {
    id: 'sp-1',
    clientName: 'Acme Corporation',
    projectName: 'Cloud Migration Platform',
    status: 'Draft',
    createdAt: '2026-02-20',
    emailKeywords: 'cloud migration proposal',
    template: 'Standard Technical Proposal',
    artifactFiles: [],
    proposalData: {
      proposal_title: 'Cloud Migration Platform for Acme Corporation',
      client_name: 'Acme Corporation',
      executive_summary: '## Executive Summary\n\nThis proposal outlines a comprehensive cloud migration strategy for Acme Corporation, designed to modernize your existing on-premise infrastructure and transition critical workloads to AWS.\n\n**Key Benefits:**\n- 40% reduction in infrastructure costs\n- 99.99% uptime SLA\n- Auto-scaling capabilities\n- Enhanced security posture',
      technical_architecture: '## Technical Architecture\n\n### Infrastructure Layer\n- **Compute:** AWS ECS Fargate for containerized workloads\n- **Database:** Amazon RDS (PostgreSQL) with Multi-AZ deployment\n- **Storage:** S3 with lifecycle policies\n- **CDN:** CloudFront for global content delivery\n\n### Application Layer\n- Microservices architecture with API Gateway\n- Event-driven processing with SQS/SNS\n- CI/CD pipeline with GitHub Actions',
      pricing_breakdown: '## Pricing Breakdown\n\n### Phase 1: Discovery & Planning - $45,000\n- Architecture assessment\n- Migration strategy document\n- Risk analysis\n\n### Phase 2: Development - $180,000\n- Core infrastructure setup\n- Application refactoring\n- Data migration scripts\n\n### Phase 3: Testing & Launch - $75,000\n- Performance testing\n- Security audit\n- Go-live support\n\n**Total Investment: $300,000**',
      timeline: '## Project Timeline\n\n- **Week 1-2:** Discovery & Planning\n- **Week 3-8:** Infrastructure Setup\n- **Week 9-14:** Application Migration\n- **Week 15-16:** Testing & QA\n- **Week 17-18:** Staged Rollout\n- **Week 19-20:** Monitoring & Optimization\n\n**Total Duration: 20 weeks**',
      assumptions: '## Assumptions\n\n- Client provides access to existing infrastructure documentation\n- Stakeholder availability for weekly sprint reviews\n- No major regulatory changes during project period\n- Current application codebase is compatible with containerization',
      next_steps: '## Next Steps\n\n1. Schedule a technical deep-dive session\n2. Provide access to current infrastructure\n3. Sign SOW and NDA\n4. Kick-off meeting within 5 business days of signing',
      email_context_summary: 'Previous communications indicate Acme is looking to migrate 3 legacy applications. CTO John Smith expressed urgency due to datacenter lease expiring Q3 2026.',
      calendar_context_summary: 'Technical review meeting scheduled for Feb 25, 2026. Follow-up demo planned for Mar 3, 2026.',
      status: 'draft',
    },
  },
  {
    id: 'sp-2',
    clientName: 'TechStart Inc',
    projectName: 'MVP Development',
    status: 'Sent',
    createdAt: '2026-02-18',
    emailKeywords: 'mvp startup development',
    template: 'Quick Estimate',
    artifactFiles: [],
    proposalData: {
      proposal_title: 'MVP Development for TechStart Inc',
      client_name: 'TechStart Inc',
      executive_summary: 'Rapid MVP development for TechStart\'s SaaS platform, targeting 8-week delivery with core features.',
      technical_architecture: 'Next.js frontend, Node.js API, PostgreSQL database, deployed on Vercel + Railway.',
      pricing_breakdown: 'Fixed price MVP: $85,000\nIncludes: Design, Development, Testing, Deployment',
      timeline: '8 weeks total: 2 weeks design, 4 weeks development, 2 weeks testing & launch',
      assumptions: 'Design mockups approved within 1 week. Single timezone collaboration.',
      next_steps: 'Awaiting client sign-off on scope document.',
      email_context_summary: 'Founder Sarah Lee wants to launch by Q2 2026.',
      calendar_context_summary: 'Kick-off call completed Feb 15.',
      status: 'sent',
    },
  },
  {
    id: 'sp-3',
    clientName: 'Global Finance Corp',
    projectName: 'Compliance Dashboard',
    status: 'Approved',
    createdAt: '2026-02-12',
    emailKeywords: 'compliance dashboard regulatory',
    template: 'Enterprise Solution',
    artifactFiles: [],
    proposalData: {
      proposal_title: 'Compliance Dashboard for Global Finance Corp',
      client_name: 'Global Finance Corp',
      executive_summary: 'Enterprise compliance monitoring dashboard with real-time regulatory tracking and automated reporting.',
      technical_architecture: 'React dashboard, .NET Core API, SQL Server, Azure deployment with SOC 2 compliance.',
      pricing_breakdown: 'Phase 1: $250,000 | Phase 2: $150,000 | Maintenance: $8,000/mo',
      timeline: '16 weeks across 3 phases with governance gates.',
      assumptions: 'Compliance team available for requirements validation. Existing SSO integration required.',
      next_steps: 'Contract signed. Project kick-off scheduled.',
      email_context_summary: 'Multiple threads with compliance officer regarding SOX requirements.',
      calendar_context_summary: 'Governance review meeting Mar 1, 2026.',
      status: 'approved',
    },
  },
]

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Loading Skeleton ---
function ProposalSkeleton() {
  return (
    <div className="space-y-6 p-6">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
      <Separator />
      <div className="space-y-4">
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
}

// --- Status Badge ---
function StatusBadge({ status }: { status: string }) {
  const normalized = (status ?? '').toLowerCase()
  if (normalized === 'sent') {
    return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">Sent</Badge>
  }
  if (normalized === 'approved') {
    return <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Approved</Badge>
  }
  return <Badge className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100">Draft</Badge>
}

// --- Editable Section ---
function EditableSection({ title, content, onSave, icon }: { title: string; content: string; onSave: (val: string) => void; icon: React.ReactNode }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(content)

  useEffect(() => {
    setDraft(content)
  }, [content])

  return (
    <Card className="border border-border/60 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {icon}
            <CardTitle className="text-base font-semibold tracking-tight">{title}</CardTitle>
          </div>
          {editing ? (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => { onSave(draft); setEditing(false) }}>
                <FiCheck className="h-4 w-4 mr-1" /> Save
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setDraft(content); setEditing(false) }}>
                <FiX className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              <FiEdit className="h-4 w-4 mr-1" /> Edit
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {editing ? (
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={10} className="font-mono text-sm" />
        ) : (
          <div className="prose-sm max-w-none">
            {renderMarkdown(content ?? '')}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// --- Agent Status Panel ---
function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="border border-border/60">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Agent Network</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {AGENTS.map((agent) => (
          <div key={agent.id} className="flex items-center gap-2 text-xs py-1">
            <div className={`h-2 w-2 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
            <div className="min-w-0">
              <span className={`font-medium truncate block ${activeAgentId === agent.id ? 'text-foreground' : 'text-muted-foreground'}`}>{agent.name}</span>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ========== MAIN PAGE ==========
export default function Page() {
  // --- Navigation ---
  const [currentView, setCurrentView] = useState<'dashboard' | 'templates' | 'history' | 'review'>('dashboard')
  const [sampleDataOn, setSampleDataOn] = useState(false)

  // --- Proposals State ---
  const [proposals, setProposals] = useState<ProposalItem[]>([])
  const [selectedProposal, setSelectedProposal] = useState<ProposalItem | null>(null)

  // --- Template State ---
  const [templates, setTemplates] = useState<ProposalTemplate[]>(DEFAULT_TEMPLATES)
  const [editingTemplate, setEditingTemplate] = useState<ProposalTemplate | null>(null)
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)

  // --- Creation Dialog ---
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    clientName: '',
    projectName: '',
    emailKeywords: '',
    dateStart: '',
    dateEnd: '',
    templateId: '',
  })

  // --- Loading & Agent ---
  const [generating, setGenerating] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  // --- Delivery State ---
  const [deliveryForm, setDeliveryForm] = useState({ recipientEmail: '', subject: '' })
  const [delivering, setDelivering] = useState(false)
  const [deliveryResult, setDeliveryResult] = useState<DeliveryResult | null>(null)

  // --- History Filter ---
  const [historySearch, setHistorySearch] = useState('')
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all')

  // --- Sample data effect ---
  useEffect(() => {
    if (sampleDataOn) {
      setProposals((prev) => {
        const existingIds = new Set(prev.map((p) => p.id))
        const toAdd = SAMPLE_PROPOSALS.filter((s) => !existingIds.has(s.id))
        return [...prev, ...toAdd]
      })
    } else {
      setProposals((prev) => prev.filter((p) => !p.id.startsWith('sp-')))
      if (selectedProposal && selectedProposal.id.startsWith('sp-')) {
        setSelectedProposal(null)
        if (currentView === 'review') setCurrentView('dashboard')
      }
    }
  }, [sampleDataOn])

  // --- Clear status message after delay ---
  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => setStatusMessage(null), 6000)
      return () => clearTimeout(timer)
    }
  }, [statusMessage])

  // --- Generate Proposal ---
  const handleGenerate = useCallback(async () => {
    if (!createForm.clientName || !createForm.projectName) {
      setStatusMessage({ type: 'error', text: 'Client name and project name are required.' })
      return
    }

    setGenerating(true)
    setActiveAgentId(ORCHESTRATOR_ID)
    setStatusMessage({ type: 'info', text: 'Generating proposal... The orchestrator is coordinating email, calendar, and writing agents.' })

    const selectedTemplate = templates.find((t) => t.id === createForm.templateId)
    const templateInstructions = selectedTemplate
      ? `\nTemplate Style: ${selectedTemplate.name}\n\nTemplate Instructions:\nExecutive Summary: ${selectedTemplate.sections.executiveSummary}\nTechnical Architecture: ${selectedTemplate.sections.architecture}\nPricing: ${selectedTemplate.sections.pricing}\nTimeline: ${selectedTemplate.sections.timeline}`
      : ''

    const dateRange = createForm.dateStart && createForm.dateEnd
      ? `\nCalendar Date Range: ${createForm.dateStart} to ${createForm.dateEnd}`
      : ''

    const message = `Generate a technical proposal for:\nClient: ${createForm.clientName}\nProject: ${createForm.projectName}${createForm.emailKeywords ? `\nEmail Search Keywords: ${createForm.emailKeywords}` : ''}${dateRange}${templateInstructions}\n\nPlease search Gmail for relevant email threads using the keywords, pull calendar events for the date range, and generate a complete structured proposal.`

    try {
      const result = await callAIAgent(message, ORCHESTRATOR_ID)

      if (result?.success) {
        const data = result?.response?.result ?? {}
        const files = Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs.artifact_files : []

        const newProposal: ProposalItem = {
          id: `p-${Date.now()}`,
          clientName: createForm.clientName,
          projectName: createForm.projectName,
          status: 'Draft',
          createdAt: new Date().toISOString().split('T')[0],
          emailKeywords: createForm.emailKeywords,
          template: selectedTemplate?.name ?? 'Custom',
          artifactFiles: files,
          proposalData: {
            proposal_title: data?.proposal_title ?? `${createForm.projectName} for ${createForm.clientName}`,
            client_name: data?.client_name ?? createForm.clientName,
            executive_summary: data?.executive_summary ?? '',
            technical_architecture: data?.technical_architecture ?? '',
            pricing_breakdown: data?.pricing_breakdown ?? '',
            timeline: data?.timeline ?? '',
            assumptions: data?.assumptions ?? '',
            next_steps: data?.next_steps ?? '',
            email_context_summary: data?.email_context_summary ?? '',
            calendar_context_summary: data?.calendar_context_summary ?? '',
            status: data?.status ?? 'draft',
          },
        }

        setProposals((prev) => [newProposal, ...prev])
        setSelectedProposal(newProposal)
        setCreateDialogOpen(false)
        setCreateForm({ clientName: '', projectName: '', emailKeywords: '', dateStart: '', dateEnd: '', templateId: '' })
        setCurrentView('review')
        setStatusMessage({ type: 'success', text: 'Proposal generated successfully!' })
      } else {
        setStatusMessage({ type: 'error', text: result?.error ?? 'Failed to generate proposal. Please try again.' })
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Network error while generating proposal.' })
    } finally {
      setGenerating(false)
      setActiveAgentId(null)
    }
  }, [createForm, templates])

  // --- Send Proposal ---
  const handleSendProposal = useCallback(async () => {
    if (!selectedProposal) return
    if (!deliveryForm.recipientEmail || !deliveryForm.subject) {
      setStatusMessage({ type: 'error', text: 'Recipient email and subject are required.' })
      return
    }

    setDelivering(true)
    setActiveAgentId(DELIVERY_AGENT_ID)
    setDeliveryResult(null)

    const pd = selectedProposal.proposalData
    const proposalContent = [
      pd?.proposal_title ? `# ${pd.proposal_title}` : '',
      pd?.executive_summary ?? '',
      pd?.technical_architecture ?? '',
      pd?.pricing_breakdown ?? '',
      pd?.timeline ?? '',
      pd?.assumptions ?? '',
      pd?.next_steps ?? '',
    ].filter(Boolean).join('\n\n')

    const message = `Send this proposal via email:\nRecipient: ${deliveryForm.recipientEmail}\nSubject: ${deliveryForm.subject}\nProposal Content:\n${proposalContent}`

    try {
      const result = await callAIAgent(message, DELIVERY_AGENT_ID)

      if (result?.success) {
        const data = result?.response?.result ?? {}
        const dr: DeliveryResult = {
          delivery_status: data?.delivery_status ?? 'unknown',
          recipient_email: data?.recipient_email ?? deliveryForm.recipientEmail,
          subject: data?.subject ?? deliveryForm.subject,
          sent_at: data?.sent_at ?? '',
          message_id: data?.message_id ?? '',
          error_details: data?.error_details ?? '',
        }
        setDeliveryResult(dr)

        if ((dr.delivery_status ?? '').toLowerCase() !== 'failed') {
          setProposals((prev) =>
            prev.map((p) =>
              p.id === selectedProposal.id ? { ...p, status: 'Sent' as const } : p
            )
          )
          setSelectedProposal((prev) => prev ? { ...prev, status: 'Sent' } : prev)
          setStatusMessage({ type: 'success', text: 'Proposal sent successfully!' })
        } else {
          setStatusMessage({ type: 'error', text: dr.error_details || 'Failed to send proposal.' })
        }
      } else {
        setStatusMessage({ type: 'error', text: result?.error ?? 'Failed to send proposal.' })
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Network error while sending proposal.' })
    } finally {
      setDelivering(false)
      setActiveAgentId(null)
    }
  }, [selectedProposal, deliveryForm])

  // --- Update proposal section ---
  const updateProposalSection = useCallback((field: keyof ProposalData, value: string) => {
    if (!selectedProposal) return
    const updated = {
      ...selectedProposal,
      proposalData: { ...selectedProposal.proposalData, [field]: value },
    }
    setSelectedProposal(updated)
    setProposals((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
  }, [selectedProposal])

  // --- Filtered history ---
  const filteredProposals = useMemo(() => {
    return proposals.filter((p) => {
      const matchesSearch = historySearch === '' || p.clientName.toLowerCase().includes(historySearch.toLowerCase()) || p.projectName.toLowerCase().includes(historySearch.toLowerCase())
      const matchesStatus = historyStatusFilter === 'all' || p.status.toLowerCase() === historyStatusFilter.toLowerCase()
      return matchesSearch && matchesStatus
    })
  }, [proposals, historySearch, historyStatusFilter])

  // --- Template save handler ---
  const handleSaveTemplate = useCallback(() => {
    if (!editingTemplate) return
    setTemplates((prev) => {
      const exists = prev.find((t) => t.id === editingTemplate.id)
      if (exists) {
        return prev.map((t) => (t.id === editingTemplate.id ? editingTemplate : t))
      }
      return [...prev, editingTemplate]
    })
    setEditingTemplate(null)
    setTemplateDialogOpen(false)
    setStatusMessage({ type: 'success', text: 'Template saved successfully.' })
  }, [editingTemplate])

  // --- Delete template ---
  const handleDeleteTemplate = useCallback((id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // --- Open proposal for review ---
  const openProposal = useCallback((proposal: ProposalItem) => {
    setSelectedProposal(proposal)
    setDeliveryForm({ recipientEmail: '', subject: `Proposal: ${proposal.proposalData?.proposal_title ?? proposal.projectName}` })
    setDeliveryResult(null)
    setCurrentView('review')
  }, [])

  // ==================== RENDER ====================
  return (
    <ErrorBoundary>
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground font-sans">
        {/* Status Message Bar */}
        {statusMessage && (
          <div className={`fixed top-0 left-0 right-0 z-50 px-4 py-2.5 text-sm font-medium text-center transition-all duration-300 ${statusMessage.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-b border-emerald-200' : statusMessage.type === 'error' ? 'bg-red-50 text-red-700 border-b border-red-200' : 'bg-blue-50 text-blue-700 border-b border-blue-200'}`}>
            <div className="flex items-center justify-center gap-2">
              {statusMessage.type === 'success' && <FiCheck className="h-4 w-4" />}
              {statusMessage.type === 'error' && <FiX className="h-4 w-4" />}
              {statusMessage.type === 'info' && <FiRefreshCw className="h-4 w-4 animate-spin" />}
              {statusMessage.text}
              <button onClick={() => setStatusMessage(null)} className="ml-4 hover:opacity-70"><FiX className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}

        <div className="flex h-screen">
          {/* ===== SIDEBAR ===== */}
          <aside className="w-64 flex-shrink-0 border-r border-border bg-secondary/50 flex flex-col">
            {/* Logo */}
            <div className="p-5 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
                  <FiFileText className="h-4 w-4 text-primary-foreground" />
                </div>
                <h1 className="text-lg font-semibold tracking-tight text-foreground">ProposalForge</h1>
              </div>
            </div>

            {/* Navigation */}
            <nav className="flex-1 p-3 space-y-1">
              <button onClick={() => setCurrentView('dashboard')} className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${currentView === 'dashboard' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent'}`}>
                <FiLayout className="h-4 w-4" /> Dashboard
              </button>
              <button onClick={() => setCurrentView('templates')} className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${currentView === 'templates' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent'}`}>
                <FiGrid className="h-4 w-4" /> Templates
              </button>
              <button onClick={() => setCurrentView('history')} className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${currentView === 'history' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-accent'}`}>
                <FiClock className="h-4 w-4" /> Proposal History
              </button>
            </nav>

            {/* Agent Status */}
            <div className="p-3 border-t border-border">
              <AgentStatusPanel activeAgentId={activeAgentId} />
            </div>

            {/* Sample Data Toggle */}
            <div className="p-3 border-t border-border">
              <div className="flex items-center justify-between">
                <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground font-medium">Sample Data</Label>
                <Switch id="sample-toggle" checked={sampleDataOn} onCheckedChange={setSampleDataOn} />
              </div>
            </div>

            {/* User Avatar */}
            <div className="p-3 border-t border-border">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center">
                  <FiUser className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="text-xs">
                  <div className="font-medium text-foreground">User</div>
                  <div className="text-muted-foreground">ProposalForge</div>
                </div>
              </div>
            </div>
          </aside>

          {/* ===== MAIN CONTENT ===== */}
          <main className="flex-1 overflow-hidden">
            <ScrollArea className="h-full">
              <div className="min-h-full">
                {/* ========== DASHBOARD ========== */}
                {currentView === 'dashboard' && (
                  <div className="p-6 space-y-6">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Dashboard</h2>
                        <p className="text-sm text-muted-foreground mt-1">Create, manage, and track your proposals</p>
                      </div>
                      <Button onClick={() => setCreateDialogOpen(true)} className="gap-2">
                        <FiPlus className="h-4 w-4" /> New Proposal
                      </Button>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Card className="border border-border/60">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Proposals</p>
                              <p className="text-2xl font-semibold mt-1">{proposals.length}</p>
                            </div>
                            <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center">
                              <FiFileText className="h-5 w-5 text-muted-foreground" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="border border-border/60">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sent</p>
                              <p className="text-2xl font-semibold mt-1">{proposals.filter((p) => p.status === 'Sent').length}</p>
                            </div>
                            <div className="h-10 w-10 rounded-lg bg-emerald-50 flex items-center justify-center">
                              <FiSend className="h-5 w-5 text-emerald-600" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="border border-border/60">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Approved</p>
                              <p className="text-2xl font-semibold mt-1">{proposals.filter((p) => p.status === 'Approved').length}</p>
                            </div>
                            <div className="h-10 w-10 rounded-lg bg-amber-50 flex items-center justify-center">
                              <FiCheck className="h-5 w-5 text-amber-600" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Proposal List */}
                    <Card className="border border-border/60">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base font-semibold">Recent Proposals</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {proposals.length === 0 ? (
                          <div className="text-center py-16">
                            <div className="h-16 w-16 rounded-2xl bg-accent mx-auto flex items-center justify-center mb-4">
                              <FiFileText className="h-8 w-8 text-muted-foreground" />
                            </div>
                            <h3 className="font-semibold text-foreground mb-1">No proposals yet</h3>
                            <p className="text-sm text-muted-foreground mb-4 max-w-sm mx-auto">Create your first AI-powered proposal by clicking the button above. The orchestrator will gather context from your Gmail and Calendar to build a complete proposal.</p>
                            <Button variant="outline" onClick={() => setCreateDialogOpen(true)} className="gap-2">
                              <FiPlus className="h-4 w-4" /> Create First Proposal
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {/* Table Header */}
                            <div className="grid grid-cols-12 gap-4 px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                              <div className="col-span-3">Client</div>
                              <div className="col-span-3">Project</div>
                              <div className="col-span-2">Template</div>
                              <div className="col-span-1">Status</div>
                              <div className="col-span-2">Created</div>
                              <div className="col-span-1">Actions</div>
                            </div>
                            <Separator />
                            {proposals.map((proposal) => (
                              <div key={proposal.id} className="grid grid-cols-12 gap-4 px-3 py-3 items-center rounded-lg hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => openProposal(proposal)}>
                                <div className="col-span-3">
                                  <p className="text-sm font-medium text-foreground truncate">{proposal.clientName}</p>
                                </div>
                                <div className="col-span-3">
                                  <p className="text-sm text-foreground/80 truncate">{proposal.projectName}</p>
                                </div>
                                <div className="col-span-2">
                                  <p className="text-xs text-muted-foreground truncate">{proposal.template}</p>
                                </div>
                                <div className="col-span-1">
                                  <StatusBadge status={proposal.status} />
                                </div>
                                <div className="col-span-2">
                                  <p className="text-xs text-muted-foreground">{proposal.createdAt}</p>
                                </div>
                                <div className="col-span-1">
                                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); openProposal(proposal) }}>
                                    <FiEdit className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* ========== TEMPLATES ========== */}
                {currentView === 'templates' && (
                  <div className="p-6 space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Templates</h2>
                        <p className="text-sm text-muted-foreground mt-1">Manage reusable proposal templates</p>
                      </div>
                      <Button onClick={() => { setEditingTemplate({ id: `tpl-${Date.now()}`, name: '', description: '', sections: { executiveSummary: '', architecture: '', pricing: '', timeline: '' }, lastUsed: '' }); setTemplateDialogOpen(true) }} className="gap-2">
                        <FiPlus className="h-4 w-4" /> Create Template
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {templates.map((tpl) => (
                        <Card key={tpl.id} className="border border-border/60 hover:shadow-md transition-shadow">
                          <CardHeader className="pb-2">
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <CardTitle className="text-sm font-semibold truncate">{tpl.name}</CardTitle>
                                <CardDescription className="text-xs mt-1 line-clamp-2">{tpl.description}</CardDescription>
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => { setEditingTemplate({ ...tpl }); setTemplateDialogOpen(true) }}>
                                  <FiEdit className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => handleDeleteTemplate(tpl.id)}>
                                  <FiTrash className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-2">
                              <div className="text-xs text-muted-foreground">
                                <span className="font-medium">Sections:</span> Executive Summary, Architecture, Pricing, Timeline
                              </div>
                              {tpl.lastUsed && (
                                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                  <FiClock className="h-3 w-3" /> Last used: {tpl.lastUsed}
                                </div>
                              )}
                            </div>
                            <div className="mt-3 pt-3 border-t border-border/40">
                              <div className="flex flex-wrap gap-1">
                                {Object.keys(tpl.sections).map((sec) => (
                                  <Badge key={sec} variant="secondary" className="text-[10px] px-1.5 py-0.5">
                                    {sec === 'executiveSummary' ? 'Exec Summary' : sec === 'architecture' ? 'Architecture' : sec === 'pricing' ? 'Pricing' : 'Timeline'}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                {/* ========== HISTORY ========== */}
                {currentView === 'history' && (
                  <div className="p-6 space-y-6">
                    <div>
                      <h2 className="text-2xl font-semibold tracking-tight text-foreground">Proposal History</h2>
                      <p className="text-sm text-muted-foreground mt-1">Search and filter past proposals</p>
                    </div>

                    {/* Filters */}
                    <div className="flex items-center gap-3">
                      <div className="relative flex-1 max-w-sm">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="Search by client or project..." className="pl-9" value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} />
                      </div>
                      <Select value={historyStatusFilter} onValueChange={setHistoryStatusFilter}>
                        <SelectTrigger className="w-40">
                          <SelectValue placeholder="All statuses" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Statuses</SelectItem>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="sent">Sent</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Results */}
                    <Card className="border border-border/60">
                      <CardContent className="p-0">
                        {filteredProposals.length === 0 ? (
                          <div className="text-center py-16">
                            <div className="h-12 w-12 rounded-xl bg-accent mx-auto flex items-center justify-center mb-3">
                              <FiSearch className="h-6 w-6 text-muted-foreground" />
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {proposals.length === 0 ? 'No proposals yet. Create your first proposal from the Dashboard.' : 'No proposals match your search criteria.'}
                            </p>
                          </div>
                        ) : (
                          <div>
                            {filteredProposals.map((proposal, idx) => (
                              <div key={proposal.id}>
                                {idx > 0 && <Separator />}
                                <div className="flex items-center justify-between px-5 py-4 hover:bg-accent/30 transition-colors cursor-pointer" onClick={() => openProposal(proposal)}>
                                  <div className="flex items-center gap-4 flex-1 min-w-0">
                                    <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center flex-shrink-0">
                                      <FiFileText className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <p className="text-sm font-medium text-foreground truncate">{proposal.proposalData?.proposal_title ?? proposal.projectName}</p>
                                        <StatusBadge status={proposal.status} />
                                      </div>
                                      <p className="text-xs text-muted-foreground mt-0.5">{proposal.clientName} &middot; {proposal.template} &middot; {proposal.createdAt}</p>
                                    </div>
                                  </div>
                                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); openProposal(proposal) }}>
                                    View <FiArrowLeft className="ml-1 h-3.5 w-3.5 rotate-180" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* ========== PROPOSAL REVIEW ========== */}
                {currentView === 'review' && (
                  <div className="flex h-full">
                    {/* Main Review Area */}
                    <div className="flex-1 overflow-y-auto">
                      <div className="p-6 space-y-5 max-w-4xl">
                        {/* Back + Title */}
                        <div className="flex items-center gap-3">
                          <Button variant="ghost" size="sm" onClick={() => { setCurrentView('dashboard'); setSelectedProposal(null); setDeliveryResult(null) }} className="gap-1.5">
                            <FiArrowLeft className="h-4 w-4" /> Back
                          </Button>
                        </div>

                        {generating ? (
                          <ProposalSkeleton />
                        ) : selectedProposal ? (
                          <>
                            {/* Title Bar */}
                            <div className="flex items-start justify-between">
                              <div>
                                <h2 className="text-xl font-semibold tracking-tight text-foreground">{selectedProposal.proposalData?.proposal_title ?? selectedProposal.projectName}</h2>
                                <div className="flex items-center gap-3 mt-1.5">
                                  <span className="text-sm text-muted-foreground">{selectedProposal.proposalData?.client_name ?? selectedProposal.clientName}</span>
                                  <StatusBadge status={selectedProposal.status} />
                                  <span className="text-xs text-muted-foreground">{selectedProposal.createdAt}</span>
                                </div>
                              </div>
                              {/* Download files */}
                              {Array.isArray(selectedProposal.artifactFiles) && selectedProposal.artifactFiles.length > 0 && (
                                <div className="flex gap-2">
                                  {selectedProposal.artifactFiles.map((file, idx) => (
                                    <a key={idx} href={file?.file_url ?? '#'} target="_blank" rel="noopener noreferrer" className="inline-flex">
                                      <Button variant="outline" size="sm" className="gap-1.5">
                                        <FiDownload className="h-3.5 w-3.5" />
                                        {file?.name ? file.name : file?.format_type ? `Download ${file.format_type.toUpperCase()}` : `Download File ${idx + 1}`}
                                      </Button>
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>

                            <Separator />

                            {/* Context Summaries (Collapsible) */}
                            {(selectedProposal.proposalData?.email_context_summary || selectedProposal.proposalData?.calendar_context_summary) && (
                              <div className="space-y-2">
                                {selectedProposal.proposalData?.email_context_summary && (
                                  <Collapsible>
                                    <CollapsibleTrigger asChild>
                                      <Button variant="ghost" className="w-full justify-between px-3 py-2 h-auto text-left">
                                        <div className="flex items-center gap-2 text-sm font-medium">
                                          <FiMail className="h-4 w-4 text-muted-foreground" />
                                          Email Context Summary
                                        </div>
                                        <FiChevronDown className="h-4 w-4 text-muted-foreground" />
                                      </Button>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                      <Card className="border border-border/40 bg-accent/30">
                                        <CardContent className="p-4">
                                          {renderMarkdown(selectedProposal.proposalData.email_context_summary)}
                                        </CardContent>
                                      </Card>
                                    </CollapsibleContent>
                                  </Collapsible>
                                )}
                                {selectedProposal.proposalData?.calendar_context_summary && (
                                  <Collapsible>
                                    <CollapsibleTrigger asChild>
                                      <Button variant="ghost" className="w-full justify-between px-3 py-2 h-auto text-left">
                                        <div className="flex items-center gap-2 text-sm font-medium">
                                          <FiCalendar className="h-4 w-4 text-muted-foreground" />
                                          Calendar Context Summary
                                        </div>
                                        <FiChevronDown className="h-4 w-4 text-muted-foreground" />
                                      </Button>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                      <Card className="border border-border/40 bg-accent/30">
                                        <CardContent className="p-4">
                                          {renderMarkdown(selectedProposal.proposalData.calendar_context_summary)}
                                        </CardContent>
                                      </Card>
                                    </CollapsibleContent>
                                  </Collapsible>
                                )}
                              </div>
                            )}

                            {/* Proposal Sections */}
                            <div className="space-y-4">
                              <EditableSection title="Executive Summary" content={selectedProposal.proposalData?.executive_summary ?? ''} onSave={(val) => updateProposalSection('executive_summary', val)} icon={<FiFileText className="h-4 w-4 text-muted-foreground" />} />
                              <EditableSection title="Technical Architecture" content={selectedProposal.proposalData?.technical_architecture ?? ''} onSave={(val) => updateProposalSection('technical_architecture', val)} icon={<FiLayout className="h-4 w-4 text-muted-foreground" />} />
                              <EditableSection title="Pricing Breakdown" content={selectedProposal.proposalData?.pricing_breakdown ?? ''} onSave={(val) => updateProposalSection('pricing_breakdown', val)} icon={<FiList className="h-4 w-4 text-muted-foreground" />} />
                              <EditableSection title="Timeline" content={selectedProposal.proposalData?.timeline ?? ''} onSave={(val) => updateProposalSection('timeline', val)} icon={<FiClock className="h-4 w-4 text-muted-foreground" />} />
                              <EditableSection title="Assumptions" content={selectedProposal.proposalData?.assumptions ?? ''} onSave={(val) => updateProposalSection('assumptions', val)} icon={<FiFile className="h-4 w-4 text-muted-foreground" />} />
                              <EditableSection title="Next Steps" content={selectedProposal.proposalData?.next_steps ?? ''} onSave={(val) => updateProposalSection('next_steps', val)} icon={<FiArrowLeft className="h-4 w-4 text-muted-foreground rotate-180" />} />
                            </div>
                          </>
                        ) : (
                          <div className="text-center py-20">
                            <p className="text-muted-foreground">No proposal selected.</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Delivery Sidebar */}
                    {selectedProposal && !generating && (
                      <aside className="w-80 flex-shrink-0 border-l border-border bg-secondary/30 p-5 space-y-5 overflow-y-auto">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground mb-1">Send Proposal</h3>
                          <p className="text-xs text-muted-foreground">Deliver this proposal via Gmail</p>
                        </div>

                        <div className="space-y-3">
                          <div>
                            <Label htmlFor="delivery-email" className="text-xs font-medium">Recipient Email *</Label>
                            <Input id="delivery-email" type="email" placeholder="client@example.com" value={deliveryForm.recipientEmail} onChange={(e) => setDeliveryForm((prev) => ({ ...prev, recipientEmail: e.target.value }))} className="mt-1" />
                          </div>
                          <div>
                            <Label htmlFor="delivery-subject" className="text-xs font-medium">Subject Line *</Label>
                            <Input id="delivery-subject" placeholder="Proposal: Project Name" value={deliveryForm.subject} onChange={(e) => setDeliveryForm((prev) => ({ ...prev, subject: e.target.value }))} className="mt-1" />
                          </div>
                          <Button onClick={handleSendProposal} disabled={delivering || !deliveryForm.recipientEmail || !deliveryForm.subject} className="w-full gap-2">
                            {delivering ? (
                              <><FiRefreshCw className="h-4 w-4 animate-spin" /> Sending...</>
                            ) : (
                              <><FiSend className="h-4 w-4" /> Send to Client</>
                            )}
                          </Button>
                        </div>

                        {/* Delivery Result */}
                        {deliveryResult && (
                          <Card className={`border ${(deliveryResult.delivery_status ?? '').toLowerCase() === 'failed' ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}>
                            <CardContent className="p-3 space-y-1.5">
                              <div className="flex items-center gap-2">
                                {(deliveryResult.delivery_status ?? '').toLowerCase() === 'failed' ? (
                                  <FiX className="h-4 w-4 text-red-600" />
                                ) : (
                                  <FiCheck className="h-4 w-4 text-emerald-600" />
                                )}
                                <span className="text-sm font-medium">{deliveryResult.delivery_status ?? 'Unknown'}</span>
                              </div>
                              {deliveryResult.recipient_email && (
                                <p className="text-xs text-muted-foreground">To: {deliveryResult.recipient_email}</p>
                              )}
                              {deliveryResult.subject && (
                                <p className="text-xs text-muted-foreground">Subject: {deliveryResult.subject}</p>
                              )}
                              {deliveryResult.sent_at && (
                                <p className="text-xs text-muted-foreground">Sent: {deliveryResult.sent_at}</p>
                              )}
                              {deliveryResult.message_id && (
                                <p className="text-xs text-muted-foreground truncate">ID: {deliveryResult.message_id}</p>
                              )}
                              {deliveryResult.error_details && (
                                <p className="text-xs text-red-600 mt-1">{deliveryResult.error_details}</p>
                              )}
                            </CardContent>
                          </Card>
                        )}

                        <Separator />

                        {/* Proposal Metadata */}
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Proposal Info</h4>
                          <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Client</span>
                              <span className="font-medium text-foreground">{selectedProposal.clientName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Project</span>
                              <span className="font-medium text-foreground truncate ml-4">{selectedProposal.projectName}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Template</span>
                              <span className="font-medium text-foreground">{selectedProposal.template}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Status</span>
                              <StatusBadge status={selectedProposal.status} />
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Created</span>
                              <span className="font-medium text-foreground">{selectedProposal.createdAt}</span>
                            </div>
                          </div>
                        </div>

                        {/* File Downloads */}
                        {Array.isArray(selectedProposal.artifactFiles) && selectedProposal.artifactFiles.length > 0 && (
                          <>
                            <Separator />
                            <div className="space-y-2">
                              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Attachments</h4>
                              {selectedProposal.artifactFiles.map((file, idx) => (
                                <a key={idx} href={file?.file_url ?? '#'} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 p-2 rounded-lg bg-accent/50 hover:bg-accent transition-colors text-xs">
                                  <FiDownload className="h-3.5 w-3.5 text-muted-foreground" />
                                  <span className="truncate">{file?.name ?? `File ${idx + 1}`}</span>
                                </a>
                              ))}
                            </div>
                          </>
                        )}
                      </aside>
                    )}
                  </div>
                )}
              </div>
            </ScrollArea>
          </main>
        </div>

        {/* ===== CREATE PROPOSAL DIALOG ===== */}
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-semibold tracking-tight">New Proposal</DialogTitle>
              <DialogDescription>Configure your proposal. The AI orchestrator will gather context from Gmail and Calendar, then generate a complete draft.</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="client-name" className="text-xs font-medium">Client Name *</Label>
                  <Input id="client-name" placeholder="Acme Corporation" value={createForm.clientName} onChange={(e) => setCreateForm((prev) => ({ ...prev, clientName: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="project-name" className="text-xs font-medium">Project Name *</Label>
                  <Input id="project-name" placeholder="Cloud Migration" value={createForm.projectName} onChange={(e) => setCreateForm((prev) => ({ ...prev, projectName: e.target.value }))} className="mt-1" />
                </div>
              </div>

              <div>
                <Label htmlFor="email-keywords" className="text-xs font-medium">Email Search Keywords</Label>
                <div className="relative mt-1">
                  <FiMail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input id="email-keywords" placeholder="cloud migration proposal acme" value={createForm.emailKeywords} onChange={(e) => setCreateForm((prev) => ({ ...prev, emailKeywords: e.target.value }))} className="pl-9" />
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">Keywords to search relevant Gmail threads for context</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="date-start" className="text-xs font-medium">Calendar Start Date</Label>
                  <Input id="date-start" type="date" value={createForm.dateStart} onChange={(e) => setCreateForm((prev) => ({ ...prev, dateStart: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label htmlFor="date-end" className="text-xs font-medium">Calendar End Date</Label>
                  <Input id="date-end" type="date" value={createForm.dateEnd} onChange={(e) => setCreateForm((prev) => ({ ...prev, dateEnd: e.target.value }))} className="mt-1" />
                </div>
              </div>

              <div>
                <Label className="text-xs font-medium">Template</Label>
                <Select value={createForm.templateId} onValueChange={(val) => setCreateForm((prev) => ({ ...prev, templateId: val }))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select a template (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((tpl) => (
                      <SelectItem key={tpl.id} value={tpl.id}>{tpl.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleGenerate} disabled={generating || !createForm.clientName || !createForm.projectName} className="gap-2">
                {generating ? (
                  <><FiRefreshCw className="h-4 w-4 animate-spin" /> Generating...</>
                ) : (
                  <><FiFileText className="h-4 w-4" /> Generate Proposal</>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ===== TEMPLATE EDITOR DIALOG ===== */}
        <Dialog open={templateDialogOpen} onOpenChange={(open) => { setTemplateDialogOpen(open); if (!open) setEditingTemplate(null) }}>
          <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-semibold tracking-tight">{editingTemplate?.name ? 'Edit Template' : 'Create Template'}</DialogTitle>
              <DialogDescription>Define reusable instructions for each proposal section. Use tokens like {'{client_name}'} and {'{project_name}'}.</DialogDescription>
            </DialogHeader>

            {editingTemplate && (
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs font-medium">Template Name *</Label>
                    <Input placeholder="Enterprise Solution" value={editingTemplate.name} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, name: e.target.value } : prev)} className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-xs font-medium">Description</Label>
                    <Input placeholder="Brief description..." value={editingTemplate.description} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, description: e.target.value } : prev)} className="mt-1" />
                  </div>
                </div>

                <Separator />

                <Tabs defaultValue="executiveSummary">
                  <TabsList className="w-full">
                    <TabsTrigger value="executiveSummary" className="flex-1 text-xs">Executive Summary</TabsTrigger>
                    <TabsTrigger value="architecture" className="flex-1 text-xs">Architecture</TabsTrigger>
                    <TabsTrigger value="pricing" className="flex-1 text-xs">Pricing</TabsTrigger>
                    <TabsTrigger value="timeline" className="flex-1 text-xs">Timeline</TabsTrigger>
                  </TabsList>
                  <TabsContent value="executiveSummary" className="mt-3">
                    <Label className="text-xs font-medium">Executive Summary Instructions</Label>
                    <Textarea className="mt-1" rows={6} placeholder="Provide a concise overview of the proposed solution..." value={editingTemplate.sections.executiveSummary} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, sections: { ...prev.sections, executiveSummary: e.target.value } } : prev)} />
                  </TabsContent>
                  <TabsContent value="architecture" className="mt-3">
                    <Label className="text-xs font-medium">Architecture Instructions</Label>
                    <Textarea className="mt-1" rows={6} placeholder="Detail the technical architecture..." value={editingTemplate.sections.architecture} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, sections: { ...prev.sections, architecture: e.target.value } } : prev)} />
                  </TabsContent>
                  <TabsContent value="pricing" className="mt-3">
                    <Label className="text-xs font-medium">Pricing Instructions</Label>
                    <Textarea className="mt-1" rows={6} placeholder="Break down costs by phase..." value={editingTemplate.sections.pricing} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, sections: { ...prev.sections, pricing: e.target.value } } : prev)} />
                  </TabsContent>
                  <TabsContent value="timeline" className="mt-3">
                    <Label className="text-xs font-medium">Timeline Instructions</Label>
                    <Textarea className="mt-1" rows={6} placeholder="Create a phased timeline with milestones..." value={editingTemplate.sections.timeline} onChange={(e) => setEditingTemplate((prev) => prev ? { ...prev, sections: { ...prev.sections, timeline: e.target.value } } : prev)} />
                  </TabsContent>
                </Tabs>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => { setTemplateDialogOpen(false); setEditingTemplate(null) }}>Cancel</Button>
              <Button onClick={handleSaveTemplate} disabled={!editingTemplate?.name} className="gap-2">
                <FiSave className="h-4 w-4" /> Save Template
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </ErrorBoundary>
  )
}
