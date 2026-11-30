<p align="center">
  <img src="assets/logo.svg" width="72" alt="Logo de TutoMind">
</p>

<h1 align="center">Arquitectura de TutoMind</h1>

<p align="center">Cómo está construido el sistema en producción, cómo fluyen los datos y por qué se tomó cada decisión.</p>

---

## Contenido

1. [Contexto del sistema](#1-contexto-del-sistema)
2. [Contenedores](#2-contenedores)
3. [Despliegue en producción](#3-despliegue-en-producción)
4. [Flujos principales](#4-flujos-principales)
5. [Modelo de datos](#5-modelo-de-datos)
6. [Modelo de riesgo explicable (XAI)](#6-modelo-de-riesgo-explicable-xai)
7. [API](#7-api)
8. [Seguridad](#8-seguridad)
9. [Decisiones de arquitectura](#9-decisiones-de-arquitectura)
10. [Límites conocidos](#10-límites-conocidos)

---

## 1. Contexto del sistema

TutoMind atiende a dos tipos de persona y usa dos servicios externos.

```mermaid
flowchart LR
    E([👩‍🎓 Estudiante]) -->|Pregunta al tutor,<br>se une a materias| TM
    D([👩‍🏫 Docente]) -->|Crea materias, sube material,<br>revisa riesgo y solicitudes| TM
    TM[["🧠 TutoMind<br>(PWA + API)"]]
    TM -->|Respuestas y embeddings| G[(Google Gemini)]
    TM -.->|"Actividad y notas<br>(cliente listo, sin conectar)"| M[(Moodle Web Services)]
```

| Actor o sistema | Relación |
|---|---|
| Estudiante | Usa el tutor en las materias donde el docente lo aprobó. |
| Docente | Gestiona sus materias y consulta los paneles de riesgo y temas. |
| Google Gemini | Genera las respuestas del tutor (`gemini-3.5-flash-lite`) y los embeddings (`gemini-embedding-001`, 1024 dimensiones). |
| Moodle | Fuente prevista de actividad y notas. El cliente está escrito y probado contra un Moodle simulado. |

---

## 2. Contenedores

```mermaid
flowchart TB
    subgraph Cliente["Navegador o celular"]
        PWA["Frontend PWA<br>Next.js 15 · React · TypeScript<br>TanStack Query · Tailwind · Motion"]
    end

    subgraph Servidor["Backend"]
        API["API REST + SSE<br>FastAPI · Pydantic v2"]
        BG["Tareas en segundo plano<br>(indexación de documentos)"]
        SVC["Servicios de dominio<br>tutor · retrieval · riesgo · temas<br>frustración · tickets · Moodle"]
    end

    DB[("PostgreSQL + pgvector<br>datos y vectores")]
    LLM[(Google Gemini)]

    PWA -->|"HTTPS + JWT<br>JSON y Server-Sent Events"| API
    API --> SVC
    API --> BG
    BG --> SVC
    SVC -->|SQLAlchemy| DB
    SVC -->|SDK google-genai| LLM
```

| Contenedor | Carpeta | Tecnología | Responsabilidad |
|---|---|---|---|
| Frontend | `frontend/` | Next.js 15 (App Router), TypeScript estricto, Tailwind, shadcn/ui, Motion, KaTeX, Shiki | Interfaz por rol, chat con streaming, paneles, PWA instalable. |
| API | `backend/app/api/` | FastAPI, Pydantic v2 | Autenticación, materias, inscripciones, documentos, tutor, analítica y solicitudes. |
| Servicios | `backend/app/services/` | Python 3.12 | RAG, riesgo XAI, detección de frustración, temas, ingesta y Moodle. |
| Base de datos | Neon | PostgreSQL + pgvector, migraciones con Alembic | Usuarios, materias, conversaciones, fragmentos con embeddings y eventos de actividad. |

El contrato [`docs/openapi.json`](openapi.json) es la **fuente única de verdad**. El frontend genera sus tipos con `npm run gen:api`. Un test del backend compara sus modelos Pydantic con el mismo archivo.

---

## 3. Despliegue en producción

```mermaid
flowchart LR
    U([Usuarios]) -->|HTTPS| V
    subgraph Vercel
        V["tutomind.vercel.app<br>Next.js (build estático + SSR)"]
    end
    subgraph Render["Render · plan gratuito · Virginia"]
        R["tutomind-api<br>uvicorn + FastAPI<br>rootDir: backend"]
    end
    subgraph Neon
        N[("PostgreSQL 18<br>+ pgvector")]
    end
    V -->|"NEXT_PUBLIC_API_URL<br>CORS_ORIGINS"| R
    R -->|DATABASE_URL| N
    R -->|GEMINI_API_KEY| G[(Google Gemini)]
    GH[GitHub · rama main] -->|Despliegue automático| R
    GH -.->|"npx vercel deploy --prod"| V
```

| Pieza | Servicio | Dirección |
|---|---|---|
| Frontend | Vercel | <https://tutomind.vercel.app> |
| Backend | Render (`render.yaml`) | <https://tutomind-api-9o6i.onrender.com> (`/health`, `/docs`) |
| Base de datos | Neon | Proyecto `tutomind` |

En cada arranque el backend ejecuta `alembic upgrade head` y después inicia `uvicorn`. No siembra datos de ejemplo en producción. El procedimiento completo está en [`DESPLIEGUE.md`](DESPLIEGUE.md).

### Configuración

Cada aplicación tiene su propio archivo de entorno. Un archivo único mezclaría secretos del servidor con variables que Next.js incrusta en el navegador.

| Archivo local | Producción | Variables principales |
|---|---|---|
| `backend/.env` | Panel de Render | `ENVIRONMENT`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`, `GEMINI_API_KEY`, `TEACHER_INVITE_CODE`, `TEST_ACCOUNTS_PASSWORD` |
| `frontend/.env.local` | Proyecto de Vercel | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_USE_MOCKS` |

---

## 4. Flujos principales

### 4.1 Indexación de un documento (ingesta RAG)

La subida responde de inmediato. La indexación corre en segundo plano.

```mermaid
sequenceDiagram
    actor D as Docente
    participant FE as Frontend
    participant API as FastAPI
    participant BG as Tarea en segundo plano
    participant G as Gemini embeddings
    participant DB as PostgreSQL + pgvector

    D->>FE: Arrastra un PDF, DOCX o PPTX
    FE->>API: POST /courses/{id}/documents (multipart)
    API->>API: Valida tipo y tamaño (máx. 20 MB)
    API->>DB: Guarda Document (status = queued)
    API-->>FE: 202 Accepted
    API->>BG: Encola la indexación
    BG->>DB: status = processing
    BG->>BG: Extrae el texto por página
    BG->>BG: Divide el texto en fragmentos de 1000 caracteres (150 de solape)
    BG->>G: Pide los embeddings (1024 dimensiones)
    G-->>BG: Vectores normalizados
    BG->>DB: Guarda DocumentChunk + embedding
    BG->>DB: status = indexed (o failed con el motivo)
    FE->>API: GET /courses/{id}/documents (consulta periódica)
    API-->>FE: Estado actualizado
```

Al arrancar, el servidor marca como `failed` los documentos que quedaron atascados en `queued` o `processing`. El docente los vuelve a subir.

### 4.2 Una pregunta al tutor (RAG con streaming)

```mermaid
sequenceDiagram
    actor E as Estudiante
    participant FE as Frontend
    participant API as FastAPI
    participant DB as PostgreSQL + pgvector
    participant G as Gemini

    E->>FE: Escribe la pregunta
    FE->>API: POST /tutor/chat/stream (JWT, historial, nivel)
    API->>DB: ¿Inscripción aprobada en la materia?
    API->>DB: Guarda el mensaje del estudiante
    API->>G: Embedding de la pregunta
    API->>DB: Busca los 4 fragmentos más cercanos de ESA materia
    API->>API: Filtra por distancia máxima y margen
    API->>API: Evalúa frustración y pedido de solución completa
    API->>G: Prompt socrático + material + historial
    alt Señal de frustración
        API-->>FE: event: frustration
    end
    loop Mientras el modelo genera
        G-->>API: Texto parcial
        API-->>FE: event: token
    end
    API-->>FE: event: sources (documento y página)
    opt Frustración persistente o 2 explicaciones sin entender
        API-->>FE: event: escalation (oferta, sin ticket)
    end
    API->>DB: Guarda la respuesta y el tema
    API-->>FE: event: done
```

Reglas del tutor:

- Responde **solo** con el material de la materia. Si ningún fragmento es relevante, lo indica y no inventa.
- El material se inserta escapado dentro del prompt. Un documento no puede inyectar instrucciones.
- Si el estudiante pide que le resuelva una tarea o un examen, el tutor explica el método y resuelve un ejemplo análogo.
- Ofrecer ayuda del docente **no** crea un ticket. El ticket se crea solo cuando el estudiante acepta (`request_human_help = true`).

### 4.3 Inscripción con aprobación

```mermaid
sequenceDiagram
    actor E as Estudiante
    actor D as Docente
    participant API as FastAPI
    participant DB as PostgreSQL

    E->>API: POST /enrollments {join_code}
    API->>DB: Busca la materia por código
    API->>DB: Enrollment (status = pending)
    API-->>E: Materia pendiente
    D->>API: GET /courses/{id}/enrollments
    API-->>D: Solicitudes pendientes
    D->>API: PATCH /courses/{id}/enrollments/{student} {approved}
    API->>DB: status = approved, decided_at = ahora
    Note over E,API: Desde ahora el tutor acepta preguntas de E en esa materia
```

### 4.4 Autenticación y roles

```mermaid
flowchart TD
    R[POST /auth/register] --> C{¿Código de docente<br>igual a TEACHER_INVITE_CODE?}
    C -- Sin código --> S[role = student]
    C -- Correcto --> T[role = teacher]
    C -- Incorrecto --> X[422 · no se crea la cuenta]
    S --> J[JWT HS256 · 1 hora]
    T --> J
    L[POST /auth/login] --> J
    J --> A{Cada petición}
    A -->|Dependencia de FastAPI| P{¿El rol y la materia<br>permiten la acción?}
    P -- Sí --> OK[200]
    P -- No --> NO[403]
```

---

## 5. Modelo de datos

```mermaid
erDiagram
    USERS ||--o{ COURSES : "dicta (teacher_id)"
    USERS ||--o{ ENROLLMENTS : "pide unirse"
    COURSES ||--o{ ENROLLMENTS : "recibe"
    COURSES ||--o{ DOCUMENTS : "tiene"
    DOCUMENTS ||--o{ DOCUMENT_CHUNKS : "se divide en"
    COURSES ||--o{ CONVERSATIONS : "agrupa"
    USERS ||--o{ CONVERSATIONS : "conversa"
    CONVERSATIONS ||--o{ MESSAGES : "contiene"
    CONVERSATIONS ||--o{ SUPPORT_TICKETS : "origina"
    USERS ||--o{ SUPPORT_TICKETS : "solicita / atiende"
    COURSES ||--o{ STUDENT_EVENTS : "registra"
    USERS ||--o{ STUDENT_EVENTS : "genera"

    USERS {
        string id PK
        string name
        string email UK
        string password_hash
        string role "student | teacher"
    }
    COURSES {
        string id PK
        string name
        string teacher_id FK
        string join_code UK "8 caracteres, sin 0/O ni 1/I"
        string moodle_course_id
    }
    ENROLLMENTS {
        string course_id PK
        string user_id PK
        string status "pending | approved | rejected"
        datetime requested_at
        datetime decided_at
    }
    DOCUMENTS {
        string id PK
        string course_id FK
        string filename
        string mime_type
        int size_bytes
        string status "queued | processing | indexed | failed"
        string error_message
    }
    DOCUMENT_CHUNKS {
        int id PK
        string document_id FK
        string course_id FK
        int chunk_index
        int page
        text content
        vector embedding "1024"
    }
    CONVERSATIONS {
        string id PK
        string course_id FK
        string student_id FK
    }
    MESSAGES {
        int id PK
        string conversation_id FK
        string role "user | assistant"
        text content
        float frustration_score
        string topic
    }
    SUPPORT_TICKETS {
        string id PK
        string course_id FK
        string student_id FK
        string conversation_id FK
        string reason
        string status "open | resolved"
        string teacher_id FK
    }
    STUDENT_EVENTS {
        int id PK
        string course_id FK
        string user_id FK
        string type
        float value
        float scale
        datetime occurred_at
        string source
    }
```

Las migraciones viven en `backend/migrations/versions/` (Alembic). Cambiar la dimensión de los embeddings exige una migración nueva.

---

## 6. Modelo de riesgo explicable (XAI)

El riesgo es un **modelo de reglas ponderadas**, no un modelo entrenado. No hay historial etiquetado para entrenar, y el docente necesita leer el motivo de cada alerta. El puntaje es exactamente la suma de los factores que muestra el panel.

```
riesgo = recortar(0.5 + Σ impacto_i, 0, 1)        impacto_i = peso_i × severidad_i,  severidad_i ∈ [-1, 1]
```

| Factor | Peso | Aumenta el riesgo cuando |
|---|---|---|
| Días sin ingresar | 0.30 | Pasan muchos días sin actividad. |
| Promedio de notas | 0.30 | El promedio está por debajo de 3.0 / 5. |
| Entregas faltantes | 0.15 | Faltan entregas recientes. |
| Confusión con el tutor | 0.10 | Muchos mensajes con frustración. |
| Uso del tutor | 0.10 | El estudiante casi no usa el tutor. |
| Solicitudes abiertas | 0.05 | Hay solicitudes de ayuda sin atender. |

```mermaid
flowchart LR
    S[Puntaje] --> A{"< 0.40"}
    A -- Sí --> V["🟢 Bajo"]
    A -- No --> B{"< 0.65"}
    B -- Sí --> M["🟡 Medio"]
    B -- No --> R["🔴 Alto"]
```

Cada respuesta de `GET /analytics/courses/{id}/risk` incluye, por estudiante, el nivel, el puntaje, la nota proyectada y la lista de factores con su impacto y una explicación en lenguaje natural. Los pesos y umbrales están en `backend/app/services/risk.py` y deben recalibrarse con datos reales.

---

## 7. API

Todas las rutas usan el prefijo `/api/v1` y JWT en la cabecera `Authorization: Bearer`. La documentación interactiva está en `/docs` del backend.

| Método | Ruta | Rol | Uso |
|---|---|---|---|
| POST | `/auth/register` | Público | Crear una cuenta (con código de docente opcional) |
| POST | `/auth/login` | Público | Iniciar sesión |
| GET | `/courses` | Ambos | Mis materias |
| POST | `/courses` | Docente | Crear una materia |
| PATCH | `/courses/{course_id}` | Docente | Renombrar una materia |
| POST | `/courses/{course_id}/join-code` | Docente | Generar un código nuevo |
| GET | `/courses/{course_id}/enrollments` | Docente | Estudiantes y solicitudes |
| PATCH | `/courses/{course_id}/enrollments/{student_id}` | Docente | Aprobar o rechazar |
| POST | `/enrollments` | Estudiante | Pedir unirse con un código |
| GET | `/courses/{course_id}/documents` | Docente | Documentos y estado |
| POST | `/courses/{course_id}/documents` | Docente | Subir un documento |
| DELETE | `/courses/{course_id}/documents/{document_id}` | Docente | Eliminar un documento |
| POST | `/tutor/chat/stream` | Estudiante | Chat con el tutor (SSE) |
| GET | `/analytics/courses/{course_id}/risk` | Docente | Semáforo con factores XAI |
| GET | `/analytics/courses/{course_id}/topics` | Docente | Temas y alertas de confusión |
| GET | `/tickets` | Docente | Solicitudes de ayuda |
| GET | `/tickets/{ticket_id}` | Docente | Solicitud con la conversación |
| PATCH | `/tickets/{ticket_id}` | Docente | Marcar como atendida o reabrir |

Eventos del stream del tutor: `token`, `sources`, `frustration`, `escalation`, `error` y `done`.

---

## 8. Seguridad

- **Contraseñas:** se guardan con hash. Mínimo 8 caracteres.
- **Tokens:** JWT HS256 con vigencia de 1 hora. Fuera de `development` el servidor exige un `JWT_SECRET` de 32 caracteres o más.
- **Cuentas de docente:** solo con `TEACHER_INVITE_CODE`, de 16 caracteres o más en producción. Sin la variable, nadie puede registrarse como docente.
- **Aislamiento por materia:** cada consulta filtra por materia y comprueba que el docente sea el dueño o que el estudiante esté aprobado.
- **Prompt injection:** el material del curso entra escapado en el prompt.
- **CORS:** solo los orígenes de `CORS_ORIGINS`.
- **Datos de ejemplo:** el script de semilla se niega a correr fuera de `development`.

---

## 9. Decisiones de arquitectura

| # | Decisión | Motivo | Consecuencia |
|---|---|---|---|
| 1 | Contrato OpenAPI como fuente única | Dos personas trabajan en paralelo sobre frontend y backend. | Un test detecta cualquier diferencia entre el contrato y los modelos. |
| 2 | pgvector dentro de PostgreSQL | Una sola base de datos para datos y vectores, en el plan gratuito de Neon. | Sin servicio vectorial aparte. Búsqueda filtrada por materia en SQL. |
| 3 | Gemini en nivel gratuito | Costo cero para el MVP. | Límites de uso. Reintentos con espera y errores claros. Material solo de demostración. |
| 4 | Cliente offline sin clave | Desarrollar y probar sin depender de la IA. | Las pruebas E2E son deterministas. |
| 5 | Riesgo por reglas ponderadas | Sin datos etiquetados. El docente necesita entender cada alerta. | Explicable y verificable. Requiere recalibrar pesos con datos reales. |
| 6 | Frustración por reglas | Gratis, determinista y comprobable. | Ignora código y fórmulas para evitar falsos positivos. |
| 7 | Streaming con Server-Sent Events | El estudiante ve la respuesta mientras se genera. | Un solo canal de ida. Los eventos están tipados en el contrato. |
| 8 | Un `.env` por aplicación | Next.js incrusta `NEXT_PUBLIC_*` en el navegador. | Los secretos del backend nunca llegan al bundle del frontend. |

---

## 10. Límites conocidos

- **Moodle no está conectado.** Sin `MOODLE_BASE_URL`, la sincronización de producción falla con un error claro.
- **El tema de cada pregunta es el documento más cercano**, no el concepto.
- **Servidor gratuito:** se duerme tras 15 minutos sin uso. La primera respuesta tarda hasta un minuto.
- **Nivel gratuito de Gemini:** Google puede usar el contenido enviado para mejorar sus modelos.

---

<p align="center"><sub><a href="MANUAL_USUARIO.md">Manual de usuario</a> · <a href="DESPLIEGUE.md">Despliegue</a> · <a href="../README.md">README</a></sub></p>
