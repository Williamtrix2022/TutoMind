<p align="center">
  <img src="assets/logo.svg" width="88" alt="Logo de TutoMind">
</p>

<h1 align="center">Manual de usuario de TutoMind</h1>

<p align="center">
  Guía paso a paso para <b>docentes</b> y <b>estudiantes</b>.<br>
  Aplicación en producción: <a href="https://tutomind.vercel.app">https://tutomind.vercel.app</a>
</p>

---

## Contenido

1. [Qué es TutoMind](#1-qué-es-tutomind)
2. [Antes de empezar](#2-antes-de-empezar)
3. [Crear una cuenta e iniciar sesión](#3-crear-una-cuenta-e-iniciar-sesión)
4. [Guía del docente](#4-guía-del-docente)
5. [Guía del estudiante](#5-guía-del-estudiante)
6. [Apariencia y uso en el celular](#6-apariencia-y-uso-en-el-celular)
7. [Solución de problemas](#7-solución-de-problemas)
8. [Preguntas frecuentes](#8-preguntas-frecuentes)
9. [Glosario](#9-glosario)

> [!NOTE]
> Las capturas de este manual usan datos de demostración. Los nombres, notas y materias no son de personas reales.

---

## 1. Qué es TutoMind

TutoMind es una plataforma web para acompañar el aprendizaje. Tiene dos partes:

| Parte | Para quién | Qué hace |
|---|---|---|
| **Tutor inteligente** | Estudiante | Explica los temas con el material que sube el docente. Da ejemplos, fórmulas y código. Cita la fuente de cada respuesta. |
| **Panel de riesgo y temas** | Docente | Muestra qué estudiantes necesitan apoyo y por qué. Muestra qué temas confunden al grupo. |

Cada persona ve solo lo que le corresponde a su rol. El docente crea materias y aprueba a sus estudiantes. El estudiante usa el tutor en las materias donde el docente lo aprobó.

```mermaid
flowchart LR
    D([Docente]) -->|"Paso 1: Crea la materia"| M[Materia]
    D -->|"Paso 2: Sube documentos"| M
    D -->|"Paso 3: Comparte el código"| E([Estudiante])
    E -->|"Paso 4: Pide unirse con el código"| M
    D -->|"Paso 5: Aprueba la solicitud"| M
    E -->|"Paso 6: Pregunta al tutor"| T{{Tutor IA}}
    M -.->|Material del curso| T
    T -->|Dudas sin resolver| S[Solicitud de ayuda]
    S --> D
    T -.->|Actividad y frustración| R[Panel de riesgo]
    R --> D
```

---

## 2. Antes de empezar

Necesita lo siguiente:

- Un navegador actualizado (Chrome, Edge, Firefox o Safari), en computador o celular.
- Un correo y una contraseña de **8 caracteres o más**.
- **Si es docente:** el **código de docente**. La institución lo entrega en privado.
- **Si es estudiante:** el **código de la materia**. Su docente se lo comparte.

> [!IMPORTANT]
> El servidor es gratuito y se duerme después de 15 minutos sin uso. La primera vez que abre la aplicación puede tardar hasta un minuto. Si ve el mensaje «El servidor está despertando», espere y no cierre la página.

---

## 3. Crear una cuenta e iniciar sesión

### 3.1 Crear una cuenta

1. Abra <https://tutomind.vercel.app>.
2. Haga clic en **Crear una cuenta**.
3. Escriba su **nombre**, su **correo** y una **contraseña**.
4. **Solo docentes:** abra **¿Eres docente?** y escriba el código de docente.
5. Haga clic en **Crear cuenta**.

<table>
  <tr>
    <td align="center"><img src="assets/manual/02-registro.png" width="420" alt="Formulario de registro"><br><sub>Registro de estudiante</sub></td>
    <td align="center"><img src="assets/manual/03-registro-docente.png" width="420" alt="Registro con código de docente"><br><sub>Registro de docente con el código</sub></td>
  </tr>
</table>

La aplicación decide el rol de la cuenta con el código:

```mermaid
flowchart TD
    A[Formulario de registro] --> B{¿Escribió un<br>código de docente?}
    B -- No --> E[Cuenta de estudiante]
    B -- Sí --> C{¿El código es correcto?}
    C -- Sí --> F[Cuenta de docente]
    C -- No --> G[Mensaje de error.<br>No se crea la cuenta]
```

### 3.2 Iniciar sesión

1. Escriba su **correo** y su **contraseña**.
2. Haga clic en **Entrar**.

La aplicación abre la pantalla de inicio de su rol. No hace falta elegir el rol al entrar.

<p align="center"><img src="assets/manual/01-login.png" width="640" alt="Pantalla de inicio de sesión"></p>

### 3.3 Cerrar sesión

Haga clic en el botón de salida, a la derecha de su nombre, en la parte inferior del menú.

---

## 4. Guía del docente

El menú del docente tiene cinco secciones:

| Sección | Para qué sirve |
|---|---|
| **Inicio** | Resumen del aula: riesgo, temas y documentos de la materia elegida. |
| **Riesgo** | Semáforo de cada estudiante con los factores que lo explican. |
| **Temas** | Temas más consultados al tutor y alertas de confusión grupal. |
| **Materias** | Crear materias, compartir el código, aprobar estudiantes y subir documentos. Los documentos viven dentro de cada materia. |
| **Solicitudes** | Dudas que los estudiantes le envían desde el tutor. |

El número rosado al lado de **Materias** y **Solicitudes** indica cuántos pendientes tiene.

### 4.1 Inicio: su aula de un vistazo

<p align="center"><img src="assets/manual/10-docente-inicio.png" width="820" alt="Inicio del docente"></p>

- Use el selector de la esquina superior derecha para cambiar de materia.
- Haga clic en la flecha de cada tarjeta para abrir la sección completa.

### 4.2 Crear una materia y compartir el código

1. Abra **Materias**.
2. Escriba el nombre en el campo **Nueva materia**.
3. Haga clic en **Crear materia**.
4. Copie el **código para unirse** con el botón de copiar.
5. Comparta el código con sus estudiantes (en clase, por correo o en Moodle).
6. Haga clic en **Gestionar materia** para abrir su detalle.

<p align="center"><img src="assets/manual/11-docente-materias.png" width="820" alt="Lista de materias del docente"></p>

> [!TIP]
> Si el código se filtra fuera del grupo, haga clic en **Generar otro código**. El código anterior deja de funcionar. Los estudiantes ya aprobados no pierden el acceso.

### 4.3 Aprobar o rechazar estudiantes

Cada solicitud aparece en **Solicitudes pendientes**, dentro de la materia.

1. Revise el nombre y el correo del estudiante.
2. Haga clic en **Aprobar** o en **Rechazar**.

Solo los estudiantes aprobados pueden usar el tutor en esa materia.

<p align="center"><img src="assets/manual/12-docente-materia-detalle.png" width="820" alt="Detalle de una materia con código, solicitudes, estudiantes y documentos"></p>

```mermaid
stateDiagram-v2
    [*] --> Pendiente: El estudiante escribe el código
    Pendiente --> Aprobada: El docente aprueba
    Pendiente --> Rechazada: El docente rechaza
    Aprobada --> [*]: Puede usar el tutor
    Rechazada --> [*]: No tiene acceso
```

### 4.4 Subir los documentos de la materia

El tutor responde **solo** con los documentos de cada materia. Suba el material antes de que los estudiantes pregunten.

1. Abra la materia en **Materias**.
2. Arrastre los archivos a la zona **Arrastra tus archivos aquí**, o haga clic en ella para elegirlos.
3. Espere a que cada archivo muestre el estado **Indexado**.

| Formato aceptado | Tamaño máximo |
|---|---|
| PDF, DOCX, PPTX | 20 MB por archivo |

La lista **Subidos**, al final de la materia, muestra el estado de cada archivo. El icono de papelera elimina un documento.

```mermaid
stateDiagram-v2
    [*] --> EnCola: Archivo subido
    EnCola --> Procesando: El servidor lo lee
    Procesando --> Indexado: Texto dividido y guardado
    Procesando --> Fallido: Archivo dañado o sin texto
    Indexado --> [*]: El tutor ya lo usa
    Fallido --> [*]: Elimínelo y súbalo otra vez
```

> [!WARNING]
> Un PDF escaneado como imagen no tiene texto. El tutor no puede leerlo. Use archivos con texto seleccionable.

### 4.5 Riesgo académico (semáforo con explicación)

La sección **Riesgo** clasifica a cada estudiante en tres niveles:

| Nivel | Color | Puntaje de riesgo |
|---|---|---|
| Bajo | 🟢 Verde | menor que 40 % |
| Medio | 🟡 Amarillo | desde 40 % hasta menos de 65 % |
| Alto | 🔴 Rojo | 65 % o más |

<p align="center"><img src="assets/manual/14-docente-riesgo.png" width="820" alt="Semáforo de riesgo del curso"></p>

Para ver **por qué** un estudiante tiene su nivel:

1. Haga clic en el estudiante en la lista.
2. Lea el panel de la derecha. Muestra la nota proyectada y cada factor con su aporte al riesgo.

<p align="center"><img src="assets/manual/14b-docente-riesgo-xai.png" width="820" alt="Factores que explican el riesgo de un estudiante"></p>

El puntaje es la suma visible de los factores. No hay cálculos ocultos:

```mermaid
flowchart TB
    subgraph Factores["Factores y su peso"]
        F1["Días sin ingresar · 30 %"]
        F2["Promedio de notas · 30 %"]
        F3["Entregas tardías o faltantes · 15 %"]
        F4["Confusión con el tutor · 10 %"]
        F5["Uso del tutor · 10 %"]
        F6["Solicitudes abiertas · 5 %"]
        F1 ~~~ F2 ~~~ F3 ~~~ F4 ~~~ F5 ~~~ F6
    end
    Factores --> S["Riesgo = 50 % + suma de aportes<br>(entre 0 % y 100 %)"]
    S --> N{Nivel}
    N -->|"menor que 40 %"| V[🟢 Bajo]
    N -->|"40 % a 65 %"| A[🟡 Medio]
    N -->|"65 % o más"| R[🔴 Alto]
```

Un factor puede **aumentar** el riesgo (rojo) o **reducirlo** (verde). Use los filtros **Alto**, **Medio** y **Bajo** para ver un grupo.

### 4.6 Temas consultados y confusión del aula

La sección **Temas** muestra lo que los estudiantes preguntan al tutor.

- **Termómetro de confusión:** porcentaje de preguntas con señales de confusión.
- **Necesitan atención:** temas con confusión grupal. Incluyen una recomendación y preguntas de ejemplo.
- **Preguntas sin material:** dudas que el tutor no pudo responder con sus documentos. Haga clic en **Subir material** para cubrirlas.

<p align="center"><img src="assets/manual/15-docente-temas.png" width="820" alt="Temas consultados y alertas de confusión"></p>

> [!NOTE]
> Una alerta de confusión grupal necesita al menos 3 preguntas de varios estudiantes. Una sola persona no activa la alerta.

### 4.7 Atender solicitudes de ayuda

Cuando un estudiante acepta enviar su duda, la solicitud llega a **Solicitudes**.

1. Abra **Solicitudes**.
2. Haga clic en una solicitud para leer la conversación completa con el tutor.
3. Ayude al estudiante en clase o por su canal habitual.
4. Haga clic en **Marcar como atendida**.

<table>
  <tr>
    <td align="center"><img src="assets/manual/16-docente-solicitudes.png" width="420" alt="Bandeja de solicitudes"><br><sub>Bandeja de solicitudes</sub></td>
    <td align="center"><img src="assets/manual/17-docente-solicitud-detalle.png" width="420" alt="Detalle de una solicitud"><br><sub>Detalle con la conversación</sub></td>
  </tr>
</table>

```mermaid
stateDiagram-v2
    [*] --> Abierta: El estudiante acepta enviar la duda
    Abierta --> Atendida: El docente la marca como atendida
    Atendida --> Abierta: El docente la reabre
```

---

## 5. Guía del estudiante

El menú del estudiante tiene dos secciones: **Inicio** y **Tutor**.

### 5.1 Unirse a una materia

1. Abra **Inicio**.
2. En **Tus materias**, escriba el código que le dio su docente.
3. Haga clic en **Unirme**.
4. Espere la aprobación. La materia muestra **Pendiente** hasta que el docente la apruebe.

<p align="center"><img src="assets/manual/20-estudiante-inicio.png" width="820" alt="Inicio del estudiante con sus materias"></p>

```mermaid
sequenceDiagram
    actor E as Estudiante
    participant App as TutoMind
    actor D as Docente
    D->>E: Comparte el código de la materia
    E->>App: Escribe el código y hace clic en Unirme
    App-->>E: Materia en estado Pendiente
    App-->>D: Nueva solicitud pendiente
    D->>App: Aprueba la solicitud
    App-->>E: Materia en estado Aprobada
    E->>App: Usa el tutor en esa materia
```

> [!TIP]
> El **Bloque de estudio** de la pantalla de inicio es un temporizador de 25 minutos de enfoque y 5 de pausa. Úselo para estudiar por bloques.

### 5.2 Preguntar al tutor

1. Abra **Tutor**.
2. Elija la **materia** en el selector superior.
3. Elija el nivel de explicación: **Básico**, **Intermedio** o **Avanzado**.
4. Escriba su pregunta en la caja inferior.
5. Pulse **Enter** o haga clic en la flecha para enviarla.

El tutor responde en tiempo real. Cada respuesta incluye:

- Una explicación paso a paso.
- Fórmulas matemáticas y bloques de código con el botón **Copiar**, cuando aplica.
- Un ejemplo práctico y una pregunta para comprobar que entendió.
- La **fuente**: documento y página del material del docente.

<p align="center"><img src="assets/manual/23-estudiante-tutor-respuesta.png" width="820" alt="Respuesta del tutor con fórmula, código y fuente"></p>

Otros controles:

| Botón | Acción |
|---|---|
| Salvavidas | Pide ayuda al docente en cualquier momento. |
| Flecha circular | Empieza una conversación nueva. |
| Cuadrado (mientras responde) | Detiene la respuesta. |

> [!IMPORTANT]
> El tutor guía el aprendizaje. Si pide que le resuelva una tarea, un taller o un examen, el tutor explica el método, resuelve un ejemplo parecido y le ofrece revisar su propio intento. No entrega la tarea resuelta.

### 5.3 Cuando sigue sin entender

El tutor detecta la frustración y adapta el tono. Si la duda continúa, le ofrece enviarla a su docente. **La solicitud solo se envía si usted acepta.**

<p align="center"><img src="assets/manual/24-estudiante-escalamiento.png" width="820" alt="El tutor ofrece enviar la duda al profesor"></p>

```mermaid
flowchart TD
    Q[Pregunta del estudiante] --> T[El tutor responde con el material]
    T --> F{¿Señales de frustración?}
    F -- No --> Q
    F -- Sí --> A[El tutor adapta el tono y baja el ritmo]
    A --> P{¿Frustración persistente<br>o 2 explicaciones sin entender?}
    P -- No --> Q
    P -- Sí --> O[El tutor ofrece enviar la duda al docente]
    O --> C{¿El estudiante acepta?}
    C -- Ahora no --> Q
    C -- Sí, enviarla --> S[Se crea la solicitud con la conversación]
    S --> D[El docente la ve en Solicitudes]
```

---

## 6. Apariencia y uso en el celular

- **Modo día y modo noche:** haga clic en el botón de **Apariencia**, en la parte inferior del menú.
- **Celular:** el menú pasa a la parte inferior de la pantalla.
- **Instalar como aplicación:** TutoMind es una PWA. En el celular, abra el menú del navegador y elija **Agregar a la pantalla de inicio** o **Instalar aplicación**.

<table>
  <tr>
    <td align="center"><img src="assets/manual/30-noche-riesgo.png" width="520" alt="Panel de riesgo en modo noche"><br><sub>Modo noche</sub></td>
    <td align="center"><img src="assets/manual/31-movil-tutor.png" width="220" alt="Tutor en el celular"><br><sub>Tutor en el celular</sub></td>
  </tr>
</table>

---

## 7. Solución de problemas

| Problema | Causa probable | Solución |
|---|---|---|
| «El servidor está despertando» | El servidor gratuito estaba dormido. | Espere hasta un minuto. La página se conecta sola. |
| «No pudimos conectar con el servidor» | Sin internet, o el servidor sigue despertando. | Revise su conexión. Espere un minuto y vuelva a intentar. |
| «Ya existe una cuenta con ese correo» | El correo ya está registrado. | Haga clic en **Entrar** e inicie sesión. |
| El código de docente no funciona | El código está mal escrito o cambió. | Revise mayúsculas y guiones. Pida el código a la institución. |
| El código de la materia no funciona | El docente generó un código nuevo. | Pida el código actual a su docente. |
| No puedo usar el tutor en una materia | La solicitud sigue **Pendiente** o fue rechazada. | Pida a su docente que apruebe la solicitud. |
| El tutor dice que el material no cubre la pregunta | No hay documentos sobre ese tema. | **Docente:** suba material sobre el tema. |
| Un documento queda en **Fallido** | El archivo no tiene texto o está dañado. | Elimine el archivo y suba una versión con texto seleccionable. |
| La respuesta del tutor tarda o se corta | Límite temporal del servicio de IA gratuito. | Espere unos segundos y envíe la pregunta otra vez. |

---

## 8. Preguntas frecuentes

**¿Mis conversaciones con el tutor son privadas?**
Su docente ve la conversación solo si usted acepta enviar una solicitud de ayuda. El panel de temas muestra preguntas de ejemplo agrupadas por tema.

**¿El riesgo es una nota?**
No. Es una alerta temprana para que el docente le ofrezca apoyo. Cada nivel muestra los factores que lo explican.

**¿El tutor inventa respuestas?**
El tutor responde con los documentos de la materia y cita la fuente. Si el material no cubre la pregunta, el tutor lo indica.

**¿Puedo estar en varias materias?**
Sí. Escriba el código de cada materia. En el tutor, elija la materia antes de preguntar.

**¿Un docente puede tener varias materias?**
Sí. Cada materia tiene su propio código, sus estudiantes y sus documentos.

**¿Qué material debo subir?**
Use solo material de clase que pueda compartir. El servicio de IA gratuito puede usar el contenido enviado para mejorar sus modelos. No suba datos personales.

---

## 9. Glosario

| Término | Significado |
|---|---|
| **Código de docente** | Clave secreta de la institución. Convierte un registro en cuenta de docente. |
| **Código de la materia** | Clave de 8 caracteres para pedir el ingreso a una materia. |
| **Indexar** | Leer un documento, dividirlo en fragmentos y guardarlo para que el tutor lo consulte. |
| **RAG** | Generación aumentada por recuperación. El tutor busca primero en el material y después redacta la respuesta. |
| **XAI** | Inteligencia artificial explicable. Cada nivel de riesgo muestra los factores que lo causan. |
| **Semáforo de riesgo** | Clasificación de cada estudiante en verde, amarillo o rojo. |
| **Nota proyectada** | Estimación de la nota final en escala de 0 a 5, según la actividad reciente. |
| **Solicitud de ayuda** | Duda que el estudiante envía al docente desde el tutor, con la conversación incluida. |
| **PWA** | Aplicación web que se instala en el celular como una aplicación normal. |

---

<p align="center"><sub>Documentación técnica: <a href="ARQUITECTURA.md">Arquitectura</a> · <a href="DESPLIEGUE.md">Despliegue</a> · <a href="../README.md">README</a></sub></p>
