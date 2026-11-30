<p align="center">
  <img src="docs/assets/banner.svg" alt="TutoMind. Tutor inteligente con IA y riesgo académico explicable" width="100%">
</p>

<p align="center">
  <a href="https://tutomind.vercel.app"><img alt="Demo en vivo" src="https://img.shields.io/badge/demo-tutomind.vercel.app-8E97FD?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <a href="docs/MANUAL_USUARIO.md"><img alt="Manual de usuario" src="https://img.shields.io/badge/manual-de%20usuario-6CB28E?style=for-the-badge&logo=readthedocs&logoColor=white"></a>
  <a href="docs/ARQUITECTURA.md"><img alt="Arquitectura" src="https://img.shields.io/badge/arquitectura-C4%20%2B%20RAG-D9A5B3?style=for-the-badge&logo=diagramsdotnet&logoColor=white"></a>
</p>

<p align="center">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-estricto-3178C6?logo=typescript&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python%203.12-009688?logo=fastapi&logoColor=white">
  <img alt="PostgreSQL + pgvector" src="https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white">
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google%20Gemini-RAG-8E75B2?logo=googlegemini&logoColor=white">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-instalable-5A0FC8?logo=pwa&logoColor=white">
  <img alt="Accesibilidad" src="https://img.shields.io/badge/Lighthouse%20a11y-100-6CB28E?logo=lighthouse&logoColor=white">
</p>

<p align="center">
  <b>TutoMind</b> es una plataforma web educativa que combina un <b>tutor con IA</b> que responde solo con el material del curso<br>
  y un <b>panel de riesgo académico explicable (XAI)</b> para que el docente actúe a tiempo.
</p>

---

## 📸 Así se ve

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/assets/manual/23-estudiante-tutor-respuesta.png" alt="Tutor con fórmulas, código y fuente"><br><sub><b>Tutor:</b> paso a paso, con LaTeX, código y la fuente citada</sub></td>
    <td width="50%" align="center"><img src="docs/assets/manual/14b-docente-riesgo-xai.png" alt="Semáforo de riesgo con factores XAI"><br><sub><b>Riesgo XAI:</b> el semáforo y los factores que lo explican</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/assets/manual/10-docente-inicio.png" alt="Inicio del docente"><br><sub><b>Docente:</b> el aula de un vistazo</sub></td>
    <td width="50%" align="center"><img src="docs/assets/manual/15-docente-temas.png" alt="Temas consultados y confusión"><br><sub><b>Temas:</b> dónde se confunde el grupo</sub></td>
  </tr>
</table>

<details>
<summary><b>Ver más pantallas</b> (registro, materias, escalamiento, modo noche y móvil)</summary>
<br>
<table>
  <tr>
    <td align="center"><img src="docs/assets/manual/03-registro-docente.png" width="400" alt="Registro con código de docente"><br><sub>Registro con código de docente</sub></td>
    <td align="center"><img src="docs/assets/manual/12-docente-materia-detalle.png" width="400" alt="Detalle de una materia"><br><sub>Materia: código, aprobaciones y documentos</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/manual/24-estudiante-escalamiento.png" width="400" alt="Oferta de enviar la duda al docente"><br><sub>El tutor ofrece enviar la duda al docente</sub></td>
    <td align="center"><img src="docs/assets/manual/17-docente-solicitud-detalle.png" width="400" alt="Solicitud de ayuda"><br><sub>Solicitud con toda la conversación</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/manual/30-noche-riesgo.png" width="400" alt="Modo noche"><br><sub>Modo noche</sub></td>
    <td align="center"><img src="docs/assets/manual/31-movil-tutor.png" width="190" alt="Tutor en el celular"><br><sub>PWA en el celular</sub></td>
  </tr>
</table>
</details>

---

## 🚀 Pruébalo

**👉 <https://tutomind.vercel.app>**

| Rol | Cómo entra | Qué puede hacer |
|---|---|---|
| 👩‍🏫 **Docente** | Se registra con el **código de docente** que entrega la institución | Crea materias, sube documentos, aprueba estudiantes, ve riesgo y temas, atiende solicitudes |
| 👩‍🎓 **Estudiante** | Se registra libremente | Se une a materias con el código del docente y usa el tutor cuando el docente lo aprueba |

> [!NOTE]
> El servidor es gratuito y se duerme tras 15 minutos sin uso. La primera carga puede tardar hasta un minuto. Si ve «El servidor está despertando», espere.

📖 Guía completa con capturas y diagramas: **[Manual de usuario](docs/MANUAL_USUARIO.md)**

---

## ✨ Funcionalidades

<table>
  <tr>
    <td width="50%" valign="top">

### 🎓 Para estudiantes
- **Tutor socrático con RAG:** responde solo con el material de la materia y cita documento y página.
- **Tres niveles:** básico, intermedio y avanzado.
- **Formato académico:** Markdown, LaTeX con KaTeX y código con botón de copiar.
- **Anti-plagio:** si pide resolver una tarea, el tutor explica el método con un ejemplo análogo.
- **Empatía:** detecta la frustración y adapta el tono.
- **El docente como último recurso:** ofrece enviar la duda y la conversación. Solo se envía si el estudiante acepta.
- **Bloque de estudio:** temporizador de 25 + 5 minutos.

</td>
    <td width="50%" valign="top">

### 👩‍🏫 Para docentes
- **Materias propias** con código para unirse y **aprobación** de cada estudiante.
- **Documentos por materia:** PDF, DOCX o PPTX hasta 20 MB, indexados en pgvector.
- **Semáforo de riesgo XAI:** verde, amarillo y rojo, con el aporte exacto de cada factor y la nota proyectada.
- **Termómetro del aula:** temas más consultados, alertas de confusión grupal y preguntas sin material.
- **Bandeja de solicitudes** con la conversación completa del tutor.
- **Modo día y noche**, PWA instalable y diseño accesible.

</td>
  </tr>
</table>

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    U(["👩‍🎓 👩‍🏫 Usuarios"]) -->|HTTPS| FE
    subgraph Vercel
        FE["Next.js 15 PWA<br>TypeScript · Tailwind · Motion"]
    end
    subgraph Render
        API["FastAPI<br>Pydantic v2 · SSE"]
    end
    subgraph Neon
        DB[("PostgreSQL<br>+ pgvector")]
    end
    FE -->|"REST + SSE · JWT"| API
    API --> DB
    API -->|"tutor y embeddings"| G[("Google Gemini")]
    API -.->|"Web Services<br>(cliente listo)"| M[("Moodle")]
```

```mermaid
sequenceDiagram
    actor E as Estudiante
    participant API as FastAPI
    participant DB as pgvector
    participant G as Gemini
    E->>API: Pregunta (materia aprobada)
    API->>G: Embedding de la pregunta
    API->>DB: 4 fragmentos más cercanos de la materia
    API->>G: Prompt socrático + material
    G-->>E: Respuesta en streaming (SSE)
    API-->>E: Fuentes, frustración y oferta de escalamiento
```

El contrato [`docs/openapi.json`](docs/openapi.json) es la **fuente única de verdad** entre frontend y backend. Detalles, modelo de datos y decisiones en **[Arquitectura](docs/ARQUITECTURA.md)**.

```text
tutomind/
├── frontend/   Next.js 15 · TypeScript estricto · Tailwind · shadcn/ui · Motion · TanStack Query · Playwright
├── backend/    FastAPI · Python 3.12 · Pydantic v2 · SQLAlchemy · Alembic · pgvector · google-genai
├── docs/       Manual, arquitectura, despliegue, contrato OpenAPI, capturas y PDF de ejemplo
└── .github/    Plantillas de issues y pull requests
```

---

## 💻 Ejecutarlo en tu máquina

**Requisitos:** Node 20+, Python 3.12 y Docker.

```bash
# 1. Base de datos y backend  →  http://localhost:8000/docs
cd backend
cp .env.example .env              # opcional: GEMINI_API_KEY (sin clave usa un tutor offline)
docker compose up -d db           # PostgreSQL + pgvector
pip install -r requirements-dev.txt
alembic upgrade head
python -m app.db.seed             # solo desarrollo: 1 materia, 1 docente y 5 estudiantes
uvicorn app.main:app --reload

# 2. Frontend  →  http://localhost:3000   (en otra terminal)
cd frontend
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev
```

**Usuarios de desarrollo:** `docente@tutomind.dev` y `ana@tutomind.dev`, con la contraseña `clave-desarrollo`.
**Sin backend:** `NEXT_PUBLIC_USE_MOCKS=true` usa respuestas simuladas basadas en el contrato.

### ⚙️ Variables de entorno

Hay **un archivo por aplicación**. Next.js incrusta todo lo `NEXT_PUBLIC_*` en el navegador, así que los secretos del backend nunca van en el frontend.

| Archivo | Variables clave |
|---|---|
| [`backend/.env.example`](backend/.env.example) | `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`, `GEMINI_API_KEY`, `TEACHER_INVITE_CODE`, `TEST_ACCOUNTS_PASSWORD` |
| [`frontend/.env.example`](frontend/.env.example) | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_USE_MOCKS` |

### 🧪 Pruebas

```bash
cd backend && pytest              # más de 530 pruebas (unitarias, API y base de datos con pgvector)
cd frontend && npm run e2e        # Playwright contra el backend real + auditoría axe, escritorio y móvil
```

**Calidad medida:** Lighthouse en producción con 100 en accesibilidad, buenas prácticas y SEO. Auditoría axe WCAG 2.1 AA sin violaciones graves.

---

## ⚖️ Límites honestos

- **El riesgo es un modelo de reglas ponderadas**, no un modelo entrenado. Es transparente: el puntaje es la suma de los factores. Los pesos deben recalibrarse con datos reales.
- **Moodle no está conectado.** El cliente está escrito y probado contra un Moodle simulado.
- **Gemini en nivel gratuito:** Google puede usar lo enviado para mejorar sus modelos. Use solo material de demostración.
- **El tema de cada pregunta es el documento más cercano**, no el concepto.
- **Servidor gratuito:** se duerme sin uso y no está pensado para cargas reales.

---

## 📚 Documentación

| Documento | Para quién | Contenido |
|---|---|---|
| 📖 [Manual de usuario](docs/MANUAL_USUARIO.md) | Docentes y estudiantes | Paso a paso con capturas, diagramas, problemas frecuentes y glosario |
| 🏗️ [Arquitectura](docs/ARQUITECTURA.md) | Desarrolladores | C4, despliegue, flujos RAG, modelo de datos, riesgo XAI, seguridad y decisiones |
| 🚀 [Despliegue](docs/DESPLIEGUE.md) | Operación | Neon, Render y Vercel paso a paso |
| 🔧 [Backend](backend/README_BACKEND.md) | Desarrolladores | Configuración, base de datos, Moodle y pruebas |
| 📑 [Contrato OpenAPI](docs/openapi.json) | Frontend y backend | Fuente única de verdad de la API |
| 📋 [Estado del MVP](docs/TutoMind_Mvp.md) · 🎬 [Guion de la demo](docs/GUION_DEMO.md) | Equipo | Alcance y presentación |

---

## 👥 Equipo

| Área | Carpeta | Responsable |
|---|---|---|
| Frontend, QA, despliegue y documentación | `/frontend`, `/docs` | [@Williamtrix2022](https://github.com/Williamtrix2022) |
| Backend (API, RAG, riesgo XAI, Moodle) | `/backend` | [@Jhon-Quiceno](https://github.com/Jhon-Quiceno) |
| Contrato de API | `/docs/openapi.json` | Ambos, con revisión cruzada |

Flujo de trabajo en [`CONTRIBUTING.md`](CONTRIBUTING.md): ramas `feat/…` desde `develop`, PR con revisión cruzada y `main` solo recibe `develop` en cada entrega.

---

## 🎨 Diseño

Estética **Apple HIG + Silent Moon**: tarjetas Bento `rounded-3xl`, movimiento con resortes y respeto por `prefers-reduced-motion`.

| | Color | Uso |
|---|---|---|
| ![](https://img.shields.io/badge/-%20%20%20%20-03174C) | `#03174C` | Fondo de noche |
| ![](https://img.shields.io/badge/-%20%20%20%20-F6F7FB) | `#F6F7FB` | Fondo de día |
| ![](https://img.shields.io/badge/-%20%20%20%20-8E97FD) | `#8E97FD` | Acento y botones |
| ![](https://img.shields.io/badge/-%20%20%20%20-6CB28E) | `#6CB28E` | Riesgo bajo |
| ![](https://img.shields.io/badge/-%20%20%20%20-F4B63F) | `#F4B63F` | Riesgo medio |
| ![](https://img.shields.io/badge/-%20%20%20%20-E5484D) | `#E5484D` | Riesgo alto |
| ![](https://img.shields.io/badge/-%20%20%20%20-FFCF86) | `#FFCF86` | Alerta de confusión |
| ![](https://img.shields.io/badge/-%20%20%20%20-D9A5B3) | `#D9A5B3` | Brillo de IA |

Reglas completas en [`CLAUDE.md`](CLAUDE.md).

<p align="center"><img src="docs/assets/logo.svg" width="40" alt=""><br><sub>Hecho con 💜 para aprender mejor.</sub></p>
