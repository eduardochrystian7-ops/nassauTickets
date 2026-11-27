# API FastAPI

Base local: `http://127.0.0.1:8000`

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/health` | Verifica a conexão com MySQL |
| POST | `/api/v1/tickets` | Emite senha SP, SE ou SG |
| GET | `/api/v1/tickets` | Lista senhas emitidas |
| POST | `/api/v1/attendance/next` | Chama a próxima senha por prioridade |
| PATCH | `/api/v1/tickets/{id}/recall` | Realiza a segunda chamada |
| PATCH | `/api/v1/tickets/{id}/start` | Inicia atendimento |
| PATCH | `/api/v1/tickets/{id}/finish` | Finaliza atendimento |
| GET | `/api/v1/calls?limit=5` | Retorna as cinco últimas chamadas |
| GET | `/api/v1/reports/daily` | Retorna indicadores diários |

A documentação interativa está em `http://127.0.0.1:8000/docs`.
