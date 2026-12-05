# 🚀 DevPilot AI

### Autonomous Software Engineering Agent

DevPilot AI is an intelligent, agent-based software engineering platform designed to automate repository analysis, bug detection, security scanning, code optimization, test generation and technical documentation.

The platform integrates specialized AI agents, static code analysis and human-in-the-loop approval workflows to improve developer productivity, software quality and maintainability.

---

## 📌 Problem Statement

Software developers spend considerable time performing repetitive tasks such as debugging, reviewing source code, identifying security vulnerabilities, writing test cases and maintaining documentation.

Traditional development tools often handle these tasks independently, requiring developers to switch between multiple platforms.

DevPilot AI addresses this challenge by integrating software engineering workflows into a unified, AI-powered development platform.

## 💡 Proposed Solution

DevPilot AI combines agentic artificial intelligence, static code analysis, GitHub integration and full-stack development to provide an intelligent repository management and analysis system.

The platform supports multiple AI providers, specialized agents, structured analysis results and controlled code-change proposals.

## ✨ Key Features

- GitHub repository registration and analysis
- Repository file explorer and source code viewer
- Python AST-based bug detection
- Bandit-based security vulnerability scanning
- AI-powered code-fix recommendations
- Automated unit test generation
- Code optimization recommendations
- Automated technical documentation
- Repository-aware AI chatbot
- Code-diff visualization
- Human-in-the-loop approval workflow
- Local pull request preparation
- Real-time analysis status tracking
- Interactive developer dashboard
- OpenAI and Gemini provider support
- Responsive dark-themed user interface

## 🤖 Specialized AI Agents

| Agent | Responsibility |
|---|---|
| Repository Understanding Agent | Analyzes repository structure and architecture |
| Bug Detection Agent | Identifies potential logical errors and defects |
| Code Fixing Agent | Generates proposed code corrections |
| Security Analysis Agent | Explains vulnerabilities and recommends remediation |
| Test Generation Agent | Generates relevant unit test cases |
| Code Optimization Agent | Suggests performance and maintainability improvements |
| Documentation Agent | Generates technical documentation |
| Repository Chat Agent | Answers repository-specific questions |

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Dashboard]
    B --> C[FastAPI Backend]
    C --> D[Repository Management]
    C --> E[AI Agent Orchestrator]
    C --> F[Database]
    D --> G[GitHub REST API]
    D --> H[Isolated Repository Workspace]
    H --> I[AST Analysis]
    H --> J[Bandit Security Scanner]
    E --> K[OpenAI API]
    E --> L[Gemini API]
    I --> E
    J --> E
    E --> M[Structured Analysis Results]
    M --> N[Human Approval Workflow]
    N --> B
```

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, Vite, TypeScript |
| UI Framework | Tailwind CSS |
| Backend | Python, FastAPI |
| Artificial Intelligence | OpenAI API, Google Gemini API |
| AI Orchestration | Custom multi-agent architecture |
| Database | SQLite, SQLAlchemy |
| Database Target | PostgreSQL |
| Code Analysis | Python AST |
| Security Analysis | Bandit |
| Data Validation | Pydantic |
| Repository Integration | GitHub REST API, Git |
| Testing | Pytest |
| Code Quality | ESLint |
| API Documentation | Swagger, OpenAPI |
| Deployment Configuration | Docker, Docker Compose |
| CI/CD Configuration | GitHub Actions |
| Development Environment | VS Code, Windows PowerShell |
| Development Assistant | GitHub Copilot Agents |

## 📂 Project Structure

```text
DevPilot-AI/
├── frontend/
│   ├── src/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── integrations/
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   └── pyproject.toml
├── .github/
│   └── workflows/
│       └── ci.yml
├── .env.example
├── .gitignore
├── compose.yaml
├── start-dev.ps1
├── stop-dev.ps1
├── ARCHITECTURE.md
├── AGENTS.md
├── TASKS.md
├── TEST_REPORT.md
├── SECURITY.md
├── DEPLOYMENT.md
├── USER_GUIDE.md
├── API_DOCUMENTATION.md
└── README.md
```

## ⚙️ Application Workflow

1. Register a GitHub repository.
2. Retrieve repository metadata.
3. Clone the repository into a controlled workspace.
4. Analyze repository structure and source files.
5. Perform static bug detection and security scanning.
6. Select an AI provider and specialized agent.
7. Generate structured findings and recommendations.
8. Review proposed code changes.
9. Approve or reject recommendations.
10. Generate documentation and local pull request drafts.

## 💻 Installation and Setup

### Prerequisites

- Python
- Node.js and npm
- Git
- Windows PowerShell
- Gemini or OpenAI API key for live AI features

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/DevPilot-AI.git
cd DevPilot-AI
```

### 2. Configure Environment Variables

Create a local `.env` file from `.env.example`.

```powershell
Copy-Item .env.example .env
```

Configure your preferred AI provider:

```env
GEMINI_API_KEY=your_gemini_api_key
OPENAI_API_KEY=your_openai_api_key
```

Only configure the providers you intend to use.

Never commit or publicly share API keys.

### 3. Install Backend Dependencies

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e .
cd ..
```

### 4. Install Frontend Dependencies

```powershell
cd frontend
npm install
cd ..
```

### 5. Start the Application

```powershell
.\start-dev.ps1
```

Alternatively, start the backend and frontend in separate terminals.

Backend:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend:

```powershell
cd frontend
npm run dev
```

### 6. Access the Application

| Service | URL |
|---|---|
| Frontend | http://127.0.0.1:5173 |
| Backend | http://127.0.0.1:8000 |
| Swagger API | http://127.0.0.1:8000/docs |
| Health Check | http://127.0.0.1:8000/api/v1/health |
| OpenAPI Schema | http://127.0.0.1:8000/openapi.json |

### 7. Stop the Application

```powershell
.\stop-dev.ps1
```

## 🖥️ Application Modules

The application provides eleven primary screens:

1. Overview Dashboard
2. Repositories
3. Repository Explorer
4. Bug Detector
5. Security Scanner
6. Code Fixer
7. Testing
8. AI Agents
9. Documentation
10. Pull Requests
11. Settings

## 📸 Application Screenshots

Add screenshots of the following modules after capturing them from the running application:

- Developer Dashboard
- Repository Explorer
- Bug Detection
- Security Scanner
- AI Agent Execution
- Code Fix Preview
- Repository Chat

## 🔐 Security Features

DevPilot AI incorporates several security measures:

- Backend-only API key management
- Secret redaction
- Repository URL validation
- Path traversal protection
- Controlled repository workspaces
- Request size restrictions
- API rate limiting
- Loopback-only API access
- Response security headers
- Repository content treated as untrusted data
- Human approval for proposed changes
- Protection against automatic execution of untrusted code
- Bounded AI retries and execution timeouts

Generated code is review-only and is not automatically executed or applied.

## 🧪 Testing and Validation

The Phase 5 local verification produced the following results:

| Testing Component | Result |
|---|---|
| Backend tests | 33 passed |
| Failed backend tests | 0 |
| Frontend production build | Passed |
| ESLint verification | Passed |
| Frontend screens checked | 11 |
| API connectivity | Verified |
| Frontend dependency audit | 0 vulnerabilities reported |
| SQLite engine reconnect persistence | Verified |
| Mocked AI provider testing | Verified |
| Live AI provider testing | Pending confirmation |
| Docker deployment | Pending |
| PostgreSQL migration | Pending |

Detailed verification results are available in `TEST_REPORT.md`.

## 🌟 Project Uniqueness

Unlike conventional AI chatbots and standalone code analysis tools, DevPilot AI combines multiple software engineering capabilities within a unified platform.

Its key differentiators include:

- Specialized multi-agent AI architecture
- Hybrid static analysis and generative AI
- Repository-aware contextual reasoning
- Multi-provider AI support
- Structured and persistent analysis results
- Security-conscious repository management
- Human-in-the-loop code review
- Unified software engineering dashboard

## 📈 Future Scope

- GitHub OAuth authentication
- Role-based access control
- Multi-user workspace management
- Repository ownership authorization
- GitLab and Bitbucket integration
- Support for additional programming languages
- Sandboxed automated test execution
- Automated pull request publishing with approval
- PostgreSQL migration and production database support
- Docker and Kubernetes deployment
- Cloud-based SaaS platform
- Enterprise DevSecOps integration
- Continuous repository monitoring
- AI-powered CI/CD failure analysis

## ⚠️ Current Limitations

DevPilot AI is currently designed for local, single-user development.

Production authentication, repository ownership authorization, durable isolated execution workers, PostgreSQL migrations and public deployment verification remain outstanding.

Live AI functionality requires valid provider credentials and successful verification.

The platform should not be exposed publicly until the remaining security and deployment requirements are addressed.

## 👩‍💻 Developer

**Anushri J**

B.E. Electronics and Communication Engineering

Sri Shakthi Institute of Engineering and Technology, Coimbatore

Interests:

- Artificial Intelligence
- Agentic AI
- Full-Stack Development
- Software Engineering
- Cybersecurity
- Cloud Computing and DevOps

## 📄 License

A project license will be specified in the LICENSE file before public distribution.

---

### DevPilot AI — Intelligent Agents. Smarter Code. Better Software.
