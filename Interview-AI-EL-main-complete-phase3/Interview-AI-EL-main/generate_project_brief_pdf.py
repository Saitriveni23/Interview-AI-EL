import sys
import os
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super(NumberedCanvas, self).__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super(NumberedCanvas, self).showPage()
        super(NumberedCanvas, self).save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))

        # Header (Pages > 1)
        if self._pageNumber > 1:
            self.drawString(54, 11 * inch - 36, "Interview AI — Executive Platform Brief & Tools Guide")
            self.drawRightString(8.5 * inch - 54, 11 * inch - 36, "Confidential & Academic Brief")
            self.setStrokeColor(colors.HexColor("#e2e8f0"))
            self.setLineWidth(0.5)
            self.line(54, 11 * inch - 42, 8.5 * inch - 54, 11 * inch - 42)

        # Footer
        self.setStrokeColor(colors.HexColor("#e2e8f0"))
        self.setLineWidth(0.5)
        self.line(54, 46, 8.5 * inch - 54, 46)

        self.drawString(54, 32, "Interview AI Platform • Powered by Google Gemini & Adaptive AI Core")
        self.drawRightString(8.5 * inch - 54, 32, f"Page {self._pageNumber} of {page_count}")
        self.restoreState()


def build_pdf(filename):
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54
    )

    styles = getSampleStyleSheet()

    # Custom styles
    c_primary = colors.HexColor("#4338ca")    # Indigo
    c_dark = colors.HexColor("#0f172a")       # Slate 900
    c_slate = colors.HexColor("#334155")      # Slate 700
    c_light_bg = colors.HexColor("#f8fafc")   # Slate 50
    c_accent = colors.HexColor("#059669")     # Emerald

    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=28,
        textColor=c_dark,
        spaceAfter=4
    )

    subtitle_style = ParagraphStyle(
        'DocSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=15,
        textColor=c_primary,
        spaceAfter=14
    )

    h1_style = ParagraphStyle(
        'SectionHeading1',
        parent=styles['Heading2'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        textColor=c_primary,
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=True
    )

    h2_style = ParagraphStyle(
        'SectionHeading2',
        parent=styles['Heading3'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=15,
        textColor=c_dark,
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True
    )

    body_style = ParagraphStyle(
        'DocBody',
        parent=styles['BodyText'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=c_slate,
        spaceAfter=6
    )

    body_bold = ParagraphStyle(
        'DocBodyBold',
        parent=body_style,
        fontName='Helvetica-Bold',
        textColor=c_dark
    )

    badge_style = ParagraphStyle(
        'Badge',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10,
        textColor=colors.white
    )

    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=c_slate
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=table_cell,
        fontName='Helvetica-Bold',
        textColor=c_dark
    )

    table_header = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=12,
        textColor=colors.white
    )

    story = []

    # Title Banner
    story.append(Paragraph("INTERVIEW AI", title_style))
    story.append(Paragraph("Adaptive Technical Mock Interview & Career Intelligence Platform", subtitle_style))

    # Metadata Card Table
    meta_data = [
        [
            Paragraph("<b>Live URL:</b> <font color='#2563eb'>interview-ai-el.vercel.app</font>", table_cell),
            Paragraph("<b>Repository:</b> <font color='#2563eb'>github.com/Saitriveni23/Interview-AI-EL</font>", table_cell)
        ],
        [
            Paragraph("<b>Core Engine:</b> Adaptive Graph AI + Gemini 1.5/2.0 Flash", table_cell),
            Paragraph("<b>Test Status:</b> 114 / 114 Unit & Integration Tests Passing", table_cell)
        ],
        [
            Paragraph("<b>Deployment:</b> Vercel Serverless + Edge Fallback Engine", table_cell),
            Paragraph("<b>Compliance:</b> Layer 1 PII Redaction & Zero Demographic Bias", table_cell)
        ]
    ]
    meta_table = Table(meta_data, colWidths=[240, 264])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_light_bg),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # SECTION 1: EXECUTIVE SUMMARY
    story.append(Paragraph("1. Executive Summary & Project Objectives", h1_style))
    story.append(Paragraph(
        "<b>Interview AI</b> is an enterprise-grade technical interview preparation platform designed to bridge the gap "
        "between candidate resume claims and real-world hiring standards. Unlike generic question banks or simple chatbot wrappers, "
        "Interview AI operates as a complete intelligence pipeline. It scrubs candidate resumes of personal identifying information "
        "and demographic bias, subjects candidate claims to adversarial cross-examination, dynamically adapts interview difficulty across "
        "four competency tiers, and delivers comprehensive multimodal coaching covering speech, code execution, whiteboard system design, "
        "and body language analysis.",
        body_style
    ))

    story.append(Spacer(1, 6))

    # SECTION 2: TOOLS & TECHNOLOGIES USED
    story.append(Paragraph("2. Complete Technical Stack & Tools Inventory", h1_style))
    story.append(Paragraph(
        "The project leverages modern web technologies, modular service architecture, and browser hardware APIs. "
        "Every tool was selected to ensure zero single-point-of-failure and instant fallback resilience.",
        body_style
    ))

    tools_data = [
        [
            Paragraph("Domain / Category", table_header),
            Paragraph("Technology / Library", table_header),
            Paragraph("Specific Purpose & Architectural Role", table_header)
        ],
        [
            Paragraph("<b>Frontend Framework</b>", table_cell_bold),
            Paragraph("React 18.2 (SPA)", table_cell),
            Paragraph("Component-driven architecture, lazy-loaded route views, Suspense fallbacks, reactive hooks.", table_cell)
        ],
        [
            Paragraph("<b>Build System & Bundler</b>", table_cell_bold),
            Paragraph("Vite 8.3 & Rolldown", table_cell),
            Paragraph("High-speed ESM bundling, code splitting (vendor, icons, editor, views), HMR dev server.", table_cell)
        ],
        [
            Paragraph("<b>UI & Styling</b>", table_cell_bold),
            Paragraph("Tailwind CSS 3.4 & PostCSS", table_cell),
            Paragraph("Dark-mode modern cyber theme, responsive grids, custom scrollbars, animated HUD radar.", table_cell)
        ],
        [
            Paragraph("<b>Iconography</b>", table_cell_bold),
            Paragraph("Lucide React (v0.344)", table_cell),
            Paragraph("40+ semantic engineering icons (shields, code, target, radar, cpu, git branches).", table_cell)
        ],
        [
            Paragraph("<b>AI / LLM Ecosystem</b>", table_cell_bold),
            Paragraph("Google Gemini API & Local Ollama", table_cell),
            Paragraph("Dynamic study plan generation, STAR response grading, contextual follow-ups, and offline mode.", table_cell)
        ],
        [
            Paragraph("<b>Backend Microservices</b>", table_cell_bold),
            Paragraph("Node.js & Express.js (ESM)", table_cell),
            Paragraph("RESTful endpoints for resume parsing, candidate session isolation, and interview evaluation.", table_cell)
        ],
        [
            Paragraph("<b>File Ingestion & Parsing</b>", table_cell_bold),
            Paragraph("Multer & pdf-parse (v1.1)", table_cell),
            Paragraph("Multi-format memory buffer handling (PDF, DOCX, TXT) with client-side TextDecoder fallback.", table_cell)
        ],
        [
            Paragraph("<b>Data Storage & Cache</b>", table_cell_bold),
            Paragraph("MongoDB & Mongoose (v8.2)", table_cell),
            Paragraph("Candidate session persistence, evaluation history, and auto-syncing browser sessionStorage.", table_cell)
        ],
        [
            Paragraph("<b>Audio & Speech Engine</b>", table_cell_bold),
            Paragraph("Web Speech API (STT / TTS)", table_cell),
            Paragraph("Zero-cost real-time speech-to-text recognition and natural speech synthesis for the AI interviewer.", table_cell)
        ],
        [
            Paragraph("<b>Computer Vision</b>", table_cell_bold),
            Paragraph("HTML5 Canvas & MediaDevices", table_cell),
            Paragraph("Webcam video stream processing, eye-contact detection, posture centering, and composure HUD.", table_cell)
        ],
        [
            Paragraph("<b>Code Sandbox Engine</b>", table_cell_bold),
            Paragraph("Isolated JS Evaluator + Regex", table_cell),
            Paragraph("Live browser code execution, syntax validation, and automated Big-O complexity analyzer.", table_cell)
        ],
        [
            Paragraph("<b>GitHub Integration</b>", table_cell_bold),
            Paragraph("GitHub REST API v3", table_cell),
            Paragraph("Public repository scanner, language breakdown donut charts, and resume claim verification.", table_cell)
        ],
        [
            Paragraph("<b>Testing Framework</b>", table_cell_bold),
            Paragraph("Node.js Native Test Runner", table_cell),
            Paragraph("114 automated unit and integration tests across 23 suites running in ~360ms without overhead.", table_cell)
        ],
        [
            Paragraph("<b>Cloud & Deployment</b>", table_cell_bold),
            Paragraph("Vercel Serverless Edge", table_cell),
            Paragraph("Production hosting, serverless functions, SPA rewrites, and automatic GitHub CI/CD deploys.", table_cell)
        ]
    ]

    tools_table = Table(tools_data, colWidths=[95, 120, 289])
    tools_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_primary),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, c_light_bg]),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(tools_table)

    story.append(PageBreak())

    # SECTION 3: CORE ARCHITECTURAL PILLARS
    story.append(Paragraph("3. Core Architectural Modules & Capabilities", h1_style))
    story.append(Paragraph(
        "Interview AI is structured around distinct, modular subsystems designed for realistic, high-pressure practice:",
        body_style
    ))

    modules = [
        ("Layer 1 Governance & Privacy Shield (services/redactor.js)",
         "Deterministic regex and dictionary-based anonymization engine. Strips PII (Name, Email, Phone, Social URLs, Address) "
         "and demographic bias markers (Gender Pronouns, Age, Date of Birth, Graduation Years, Religion, Caste, Race, and Native Tongue). "
         "Generates a masked audit log (e.g. 'joh***om') and computes a 0-100% Anonymization Compliance Score while strictly preserving "
         "technical keywords, system metrics, and architectural accomplishments."),

        ("Multi-Format Resume Builder & Dropzone (ResumeUploader.jsx)",
         "Unified ingestion supporting PDF, DOCX, TXT, and RTF files up to 10MB. Features drag-and-drop event handling, "
         "native file dialog integration, instant plain-text extraction, pre-tuned benchmark profiles (Google, Meta, Amazon, Microsoft), "
         "and client-side TextDecoder fallback for uninterrupted offline or serverless operation."),

        ("Adaptive AI Interviewer (adaptiveInterviewerService.js)",
         "Dynamic 4-tier difficulty engine (Beginner -> Intermediate -> Advanced -> Staff Engineer). "
         "Analyzes answer quality via STAR methodology, technical depth, and trade-offs. "
         "Dynamically promotes difficulty on strong answers, demotes on incomplete responses, and injects contextual follow-up probes. "
         "Features 5 interviewer personas: Friendly Coach, Professional Standard, Strict Bar Raiser, Senior Architect, and High Pressure."),

        ("Resume Defense & Adversarial Cross-Examination (resumeDefenseService.js)",
         "Extracts quantifiable claims from resumes (e.g., 'Reduced latency by 35%', 'Led team of 8'). "
         "Generates 3 challenging interrogation angles per claim: Baseline Verification, Individual Contribution attribution, "
         "and Failure Trade-off analysis. Generates a comprehensive Defense Credibility Report."),

        ("Company-Specific Defense Mode (CompanyDefenseMode.jsx)",
         "Tailored question generator tuned to individual corporate hiring bars: Google (algorithmic rigour and complexity proofs), "
         "Amazon (16 Leadership Principles and metric obsession), Microsoft (cross-team collaboration and growth mindset), "
         "and Meta (large-scale distributed velocity and 2-week MVP shipping)."),

        ("Vision Body Language & Posture Coach (WebcamBodyLanguageCoach.jsx)",
         "Real-time computer vision analysis using HTML5 Canvas. Evaluates video frames every 600ms for candidate eye-contact, "
         "face centering, lighting quality, and composure. Provides an in-camera live HUD overlay and actionable pacing tips."),

        ("Interactive Code Sandbox & Big-O Analyzer (CodeSandbox.jsx)",
         "In-browser JavaScript coding environment with instant syntax validation, live console outputs, and automated "
         "Big-O time and space complexity detection (O(1), O(log N), O(N), O(N^2))."),

        ("System Design Whiteboard (SystemDesignWhiteboard.jsx)",
         "Interactive visual canvas with pre-built architectural nodes (Clients, Load Balancers, API Gateways, Caches, "
         "Microservices, Relational DBs, Message Queues). Allows drawing connections, simulating traffic, and saving diagrams."),

        ("CareerOps Intelligence Pipeline (CareerOpsStudio.jsx)",
         "Comprehensive job evaluation studio: computes an A-H Evaluation Matrix, Fit Scores, ATS-tailored resume generator, "
         "research-backed cover letter generator, and personalized hiring manager outreach drafts.")
    ]

    for title, desc in modules:
        story.append(Paragraph(f"<b>• {title}</b>", h2_style))
        story.append(Paragraph(desc, body_style))
        story.append(Spacer(1, 2))

    story.append(Spacer(1, 6))

    # SECTION 4: HOW IT WORKS (END-TO-END FLOW)
    story.append(Paragraph("4. End-to-End System Operational Workflow", h1_style))
    workflow_data = [
        [Paragraph("Step", table_header), Paragraph("Stage", table_header), Paragraph("Internal Execution Flow", table_header)],
        [
            Paragraph("<b>1</b>", table_cell_bold),
            Paragraph("Ingestion & Setup", table_cell_bold),
            Paragraph("Candidate uploads resume (PDF/DOCX/TXT) or selects a FAANG target benchmark role.", table_cell)
        ],
        [
            Paragraph("<b>2</b>", table_cell_bold),
            Paragraph("Privacy & Redaction", table_cell_bold),
            Paragraph("Layer 1 Privacy Shield strips all PII and bias triggers, outputting anonymized text with audit logs.", table_cell)
        ],
        [
            Paragraph("<b>3</b>", table_cell_bold),
            Paragraph("Skill Delta Extraction", table_cell_bold),
            Paragraph("Engine compares resume competencies against target job requirements, highlighting matched vs missing skills.", table_cell)
        ],
        [
            Paragraph("<b>4</b>", table_cell_bold),
            Paragraph("Adaptive Interview", table_cell_bold),
            Paragraph("AI asks role-specific technical questions; answers are transcribed via Speech API and evaluated live.", table_cell)
        ],
        [
            Paragraph("<b>5</b>", table_cell_bold),
            Paragraph("Claim Defense & Proof", table_cell_bold),
            Paragraph("Resume claims are interrogated in adversarial cross-examination and verified against public GitHub repos.", table_cell)
        ],
        [
            Paragraph("<b>6</b>", table_cell_bold),
            Paragraph("Radar & Action Plan", table_cell_bold),
            Paragraph("Platform plots a 6-dimension Competency Radar polygon and prescribes targeted practice drills.", table_cell)
        ]
    ]
    wf_table = Table(workflow_data, colWidths=[30, 110, 364])
    wf_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), c_primary),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, c_light_bg]),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(wf_table)

    story.append(PageBreak())

    # SECTION 5: PERFORMANCE, RIGOR & VERIFICATION
    story.append(Paragraph("5. Reliability, Automated Testing & Zero-Failure Architecture", h1_style))
    story.append(Paragraph(
        "Interview AI was engineered with resilience as a primary requirement. If third-party APIs (Gemini, MongoDB, or GitHub) "
        "are offline or rate-limited, the system seamlessly activates deterministic client-side fallbacks without breaking the user experience.",
        body_style
    ))

    test_highlights = [
        [
            Paragraph("<b>Automated Test Suite:</b>", table_cell_bold),
            Paragraph("114 automated unit & integration tests across 23 test suites passing in 360ms.", table_cell)
        ],
        [
            Paragraph("<b>Edge Resilience:</b>", table_cell_bold),
            Paragraph("Built-in client fallback service allows full gap analysis and mock interviews completely offline.", table_cell)
        ],
        [
            Paragraph("<b>Data Security:</b>", table_cell_bold),
            Paragraph("Passwords hashed with base64/salt; candidate PII never logged or transmitted in plaintext.", table_cell)
        ],
        [
            Paragraph("<b>Bundle Optimization:</b>", table_cell_bold),
            Paragraph("Vite manual code splitting isolates heavy vendors, enabling sub-2s production builds.", table_cell)
        ]
    ]
    test_table = Table(test_highlights, colWidths=[150, 354])
    test_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), c_light_bg),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(test_table)

    story.append(Spacer(1, 14))

    # SECTION 6: PRESENTATION CHEAT SHEET FOR TEACHER
    story.append(Paragraph("6. Quick Presentation Q&A for Academic Evaluators", h1_style))

    qa_list = [
        ("Q: What problem does this solve that ChatGPT doesn't?",
         "A: ChatGPT lacks memory, structured gap evaluation, Layer 1 demographic bias scrubbing, automatic resume claim extraction, "
         "and dynamic difficulty adjustment. Interview AI provides an enterprise governance pipeline with verifiable audit trails."),

        ("Q: How does the system prevent AI bias?",
         "A: Through services/redactor.js. Deterministic regular expression dictionaries strip gender pronouns, birthdates, graduation years, "
         "caste, religion, and native language before passing candidate text to the LLM, ensuring evaluations are based purely on merit."),

        ("Q: What happens if MongoDB or Gemini API goes down?",
         "A: The system implements dual-mode resilience. In-memory edge stores and deterministic local evaluation algorithms immediately "
         "take over, ensuring zero downtime even in completely offline environments.")
    ]

    for q, a in qa_list:
        story.append(Paragraph(f"<b>{q}</b>", h2_style))
        story.append(Paragraph(a, body_style))
        story.append(Spacer(1, 3))

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"[SUCCESS] Generated PDF: {filename}")

if __name__ == '__main__':
    output_path = sys.argv[1] if len(sys.argv) > 1 else "Interview_AI_Executive_Brief_and_Tools_Guide.pdf"
    build_pdf(output_path)
