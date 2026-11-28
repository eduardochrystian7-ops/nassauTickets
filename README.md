# nassauTickets

Sistema de controle de atendimento para um Laboratório de Análises Clínicas.

## Arquitetura

- `frontend/`: Ionic React + Capacitor;
- `backend/`: Python 3.14 + FastAPI + SQLAlchemy;
- MySQL 8.0: persistência das senhas, atendimento e auditoria.

## Executar localmente

### API

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
uvicorn app.main:app --reload --port 8000
```

- Saúde da API: `http://127.0.0.1:8000/health`
- Documentação e testes: `http://127.0.0.1:8000/docs`

Antes de iniciar a API, configure o `DATABASE_URL` no arquivo `backend/.env` com os dados do MySQL e ajuste `CORS_ORIGINS` para as origens permitidas do frontend. O arquivo `.env.example` contém a configuração de referência.

Na inicialização, a API cria as tabelas declaradas pelos modelos SQLAlchemy quando elas ainda não existem.

## Teste por outras pessoas (Docker)

Para que professores e colegas testem em outra máquina, use a versão empacotada. Ela sobe MySQL, FastAPI e o frontend juntos; o navegador acessa somente o frontend em uma URL única.

1. Instale o Docker Desktop e abra-o.
2. Na raiz do projeto, crie o arquivo de configuração sem expor senhas no Git:

```powershell
Copy-Item .env.docker.example .env.docker
```

3. Edite `.env.docker` e substitua as duas senhas de exemplo por senhas fortes, sem `@`, `:`, `/` ou `#`.
4. Inicie os serviços:

```powershell
docker compose --env-file .env.docker up --build -d
```

5. No seu computador, abra `http://localhost:8080`. Na mesma rede Wi-Fi, outras pessoas acessam `http://SEU_IP_LOCAL:8080`.

Para descobrir o IP local, execute `ipconfig` e use o valor IPv4. Se o Firewall perguntar, permita acesso em rede privada à porta 8080. Para encerrar os serviços:

```powershell
docker compose --env-file .env.docker down
```

Para teste fora da sua rede (por exemplo, o professor na casa dele), publique estes mesmos containers em um provedor de nuvem com Docker e MySQL gerenciado. Não publique a porta do MySQL: mantenha apenas a URL HTTPS do frontend exposta.

## Backend

O backend é uma API REST construída com **Python, FastAPI e SQLAlchemy**, utilizando **MySQL** como banco de dados e **Pydantic** para validação dos dados de entrada e saída.

### Estrutura do backend

```text
backend/
|-- app/
|   |-- api/routes/       # Endpoints da API
|   |-- core/             # Configurações da aplicação
|   |-- db/               # Conexão e sessão do SQLAlchemy
|   |-- models/           # Modelos de banco de dados
|   |-- schemas/          # Contratos Pydantic das requisições e respostas
|   `-- main.py           # Inicialização da aplicação e CORS
|-- .env.example          # Variáveis de ambiente de referência
`-- requirements.txt      # Dependencias Python
```

### Principais recursos da API

| Recurso | Prefixo | Responsabilidade |
|---|---|---|
| Senhas | `/api/v1/tickets` | Emissão, consulta e mudança de estado das senhas |
| Atendimento | `/api/v1/attendance` | Painel operacional e chamada da próxima senha |
| Chamadas | `/api/v1/calls` | Consulta das chamadas recentes |
| Relatórios | `/api/v1/reports` | Resumos diários, por período, prioridade e guichê |
| Autenticação | `/api/v1/auth` | Cadastro e login de usuários com senha criptografada |

A API também disponibiliza:

- `GET /health`: verifica se a aplicacao consegue conectar ao MySQL;
- `GET /docs`: interface interativa Swagger UI;
- `GET /redoc`: documentacao alternativa em Redoc.

### Configuracao

As configuracoes da API sao lidas de variaveis de ambiente pelo `app/core/config.py`:

| Variavel | Obrigatoria | Finalidade |
|---|---|---|
| `APP_NAME` | Nao | Nome exibido pela aplicacao FastAPI |
| `ENVIRONMENT` | Nao | Identifica o ambiente de execucao |
| `DATABASE_URL` | Sim | URL SQLAlchemy de conexao com o MySQL |
| `CORS_ORIGINS` | Nao | Lista de origens separadas por virgula |

Exemplo de configuracao:

```env
APP_NAME=Nassau Tickets API
ENVIRONMENT=development
DATABASE_URL=mysql+pymysql://usuario:senha@127.0.0.1:3306/nassau_tickets
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### Aplicativo

```powershell
cd frontend
npm install
npm run dev
```

Crie `frontend/.env` a partir de `frontend/.env.example` antes de executar o aplicativo.

## Objetivo

Permitir a emissão anônima de senhas, o atendimento por guichê e a visualização das chamadas e dos indicadores operacionais.

## Tecnologias

- Ionic React + Capacitor para aplicativo Android/iOS e PWA;
- estado local para a demonstração sem backend.

## Estrutura

- `frontend/`: aplicativo Ionic React com integração Capacitor;
- `docs/`: artefatos de branding, MER, mockups, UML e requisitos;
- `backend/`: API FastAPI para autenticação, senhas, atendimento, chamadas e relatórios.

## Como executar o frontend

```bash
cd frontend
npm install
npm run dev
```

## Funcionalidades demonstradas

- emissão de senhas SP, SE e SG com numeração `YYMMDD-PPSQ`;
- fila local com prioridade SP → SE → SG;
- fluxo de chamada, início, rechamada e finalização do atendimento;
- painel das cinco últimas chamadas;
- resumo diário e trilha de auditoria.

## Membros

| Nome | Matrícula | Papel |
|-----------------------------------------------------------|
| Chrystian Eduardo Santos Sousa | 01862423 | Scrum Master |
| Heytor Farias Fernando da Silva | 01857126 | Documentador |
| Jair Liberato da Silva Filho | 01864955 | Testador |
| Luiz Vinicius da Silva Cavalcanti | 01863636 | Testador |
| Marcelo Nascimento Da Silva | 01865122 | Desenvolvedor |
| Thiago Henrique Dos Santos Medino Rodrigues | 01864917 | Testador |

## Branches

- `main`: versão estável;
- `dev`: desenvolvimento e integração das funcionalidades.

##  Regras de Negócio e Senhas

O sistema gerencia três tipos principais de atendimento, respeitando a seguinte ordem de prioridade na fila:
1. **SP (Prioritário):** Gestantes, idosos, PCDs e casos de urgência leve.
2. **SE (Exames):** Coleta de sangue, entrega de materiais e triagem laboratorial.
3. **SG (Geral):** Informações, cadastros e retirada de laudos.

## Capacitor (Android)

Após instalar o Android Studio e o SDK Android, sincronize os arquivos web e abra o projeto nativo:

```bash
cd frontend
npm run android
```

Para iOS, execute `npm run ios` em um macOS com o Xcode instalado.

