# Dashboard: CI → QA → promoción → producción

## Estado y arquitectura

La aplicación productiva vive en `https://ddna.com.ar/observatorio/`. QA vive en
`https://qa.ddna.com.ar/observatorio/`, en un contenedor distinto y sin puerto
publicado. Caddy es el único punto de entrada. Ambos comparten el VPS y la red
Docker `ddna_frontend`; no se duplica Supabase.

El workflow `CI` corre en PR y push a `main`: `npm ci`, tests, TypeScript, lint,
build y smoke con datos ficticios. Después de un CI de `main` exitoso,
`Deploy QA` llama por SSH a un controlador restringido en la VPS. El controlador
comprueba que el SHA sea el tip actual de `main`, descarga esa revisión, crea
**una** imagen local con etiqueta y label OCI del SHA, despliega solo
`dashboard_qa`, espera el healthcheck y prueba las rutas HTTPS. El recibo
`qa-passed.json` registra SHA, image ID, container ID y estado.

`Promote to Production` es manual y solo acepta el SHA del recibo QA actual,
integrado en `main`.
El controlador compara el image ID en el recibo y el contenedor QA, su label OCI,
salud y smoke HTTPS. Guarda la imagen productiva anterior y recrea **solo**
`dashboard` con el **mismo image ID** de QA, sin build. Una falla recuperable
restaura automáticamente la imagen anterior. `Rollback Production` es manual,
verifica que el recibo sea de la versión activa y restaura la imagen preservada.
Los tres comandos usan el mismo lock VPS y la concurrencia GitHub no cancela
un despliegue en curso.

Se reutilizan el CI, Dockerfile, Compose, Caddy, host pinning, contenedor y red
existentes. La propuesta GHCR previa (`publish.yml`/`deploy.yml`) se reemplaza:
no estaba activada ni instalada y fallaba al publicar por configuración ausente.
Construir en la VPS evita sumar un registry y mantener credenciales de GHCR.

## QA y datos

QA **no recibe** service role, OpenAI ni secreto interno. Su archivo
`secrets/dashboard-qa.env` contiene solamente la URL pública de Supabase y su
anon key pública, tomada del runtime vigente y nunca versionada. `DDNA_ENV=qa`
muestra una etiqueta visible. `DDNA_QA_READ_ONLY=true` bloquea POST/PUT/PATCH/
DELETE de la aplicación antes de los handlers y server actions. Caddy bloquea
esas operaciones en el host QA y las solicitudes directas a Supabase cuyo
`Origin` es `https://qa.ddna.com.ar`, salvo el endpoint exacto
`POST /auth/v1/token` para renovar la sesión. Esto protege de escrituras
accidentales de contenido, pero no aísla los datos frente a un cliente malicioso.
Las operaciones de edición siguen bloqueadas.

## Auth en QA y producción

Ambos ambientes comparten Supabase Auth y la base de datos. Google usa un único
callback en Supabase: `https://supabase.ddna.com.ar/auth/v1/callback`. Luego
Supabase vuelve al `redirectTo` enviado por la aplicación. GoTrue permite ambos
callbacks de aplicación: `https://ddna.com.ar/observatorio/auth/callback` y
`https://qa.ddna.com.ar/observatorio/auth/callback`; `SITE_URL` permanece en
producción como fallback.

La misma imagen recibe `APP_ORIGIN` al iniciar el contenedor: producción usa
`https://ddna.com.ar` y QA `https://qa.ddna.com.ar`. El callback y el proxy
resuelven sus redirects con esa variable, validada contra una lista cerrada;
no confían en un `Host` arbitrario ni en el host interno de Docker.
`NEXT_PUBLIC_BASE_PATH=/observatorio` es igual para ambos en el build. Las
cookies de Supabase son de host, sin `Domain=.ddna.com.ar`; las sesiones del
navegador quedan separadas. El logout local evita revocar la sesión del otro
ambiente.

QA permite login con Google y lectura de pantallas autorizadas. El intercambio
PKCE y la renovación de token son operaciones de Auth y no habilitan escrituras
de datos desde QA. Probar con un usuario existente que ya tenga rol; una cuenta
Google nueva podría crear una identidad en el Auth compartido.
Las consultas de `settings`, `user_roles`, `role_permissions` y
`user_permissions` en QA usan la anon key pública; sus políticas SELECT en el
Supabase activo lo permiten. Producción conserva su cliente de servicio para
esas consultas. Si se endurecen esas políticas, revisar esta dependencia antes
de desplegarla a QA.

## Configuración única de GitHub

El administrador del repositorio debe crear los entornos `qa` y `production`
con acceso a `main`. `qa` se despliega sin aprobación; `production` debe tener
Required Reviewers si el plan lo admite. Si no, el `workflow_dispatch` manual
es la aprobación operativa. En ambos entornos se guarda el mismo secreto
`DDNA_DASHBOARD_QA_KEY` y `DDNA_DASHBOARD_PROD_KEY`, dos claves privadas SSH
dedicadas. La de QA solo permite `qa`; la de producción solo `promote` y
`rollback`. Nunca se envían a PR ni se guardan en el repositorio. Cada public
key se instala para `deploy` con forced command hacia `dashboard-pipeline.py`
y `restrict` (sin port/agent/X11 forwarding). Los entornos `qa` y
`Production` y sus secretos quedaron configurados en el repositorio
`DDNA-desarrollo/ddna-dashboard` el 21/12/2026. `Production` exige revisión de
`LautyUCC`; ambos entornos solo admiten `main`.

Proteger `main` con PR, revisión y el check `Validate dashboard`; bloquear
force push y borrado. Verificar primero que esos requisitos sean compatibles
con el flujo actual de Luca. No usar el `configure-github.sh` histórico: apunta
a la URL HTTP antigua y al controlador GHCR desactivado.

## Instalación VPS

1. Copiar `deploy/compose.dashboard-qa.yml` a
   `/home/deploy/ddna-infra/compose.dashboard-qa.yml`. Crear
   `secrets/dashboard-qa.env` modo `0600`, copiando **solo** los dos valores
   públicos de `secrets/dashboard-https.env` (runtime HTTPS activo);
   el template es `deploy/qa.env.example`.
2. Instalar `deploy/pipeline.py` como
   `/home/deploy/ddna-infra/cicd/dashboard-pipeline.py`, modo `0700`, usuario
   `deploy`. Crear dos pares SSH dedicados; las privadas quedan solo en un
   almacén protegido y en sus respectivos secretos de GitHub. Las públicas
   se instalan en `authorized_keys` con:
   `command="/usr/bin/python3 /home/deploy/ddna-infra/cicd/dashboard-pipeline.py qa",restrict`
   y
   `command="/usr/bin/python3 /home/deploy/ddna-infra/cicd/dashboard-pipeline.py promote,rollback",restrict`.
3. Agregar solo el registro A `qa.ddna.com.ar` a la IP vigente, DNS only.
   Respaldar el Caddyfile activo, agregar la ruta QA y el bloqueo de mutaciones
   con `deploy/Caddyfile.qa.example`, validar con `caddy validate`. El Caddy
   activo tiene `admin off`, por lo que `caddy reload` no funciona; reiniciar
   solo `ddna-edge` y comprobar de inmediato WordPress y Dashboard.
   No modificar la ruta productiva ni WordPress.
4. Ejecutar una QA manual del SHA de `main` para probar la instalación. Luego
   activar el secreto y los workflows de GitHub. El primer merge a `main`
   ejecutará CI y QA automáticamente.

## Uso cotidiano

1. Luca crea branch y PR.
2. `Validate dashboard` debe estar verde.
3. Merge a `main` dispara CI y, si pasa, `Deploy QA`.
4. Revisar `https://qa.ddna.com.ar/observatorio/`, SHA e image ID en el output.
5. Tras validar QA, avisar a DevOps antes de la promoción.
6. En Actions ejecutar `Promote to Production` con el SHA completo y la
   referencia del aviso. El workflow falla si QA no tiene esa imagen saludable.
7. Revisar la URL productiva. En caso necesario, ejecutar `Rollback Production`.

## Diagnóstico

Los recibos protegidos están en
`/home/deploy/ddna-infra/cicd/dashboard-pipeline/`. Ninguno contiene claves.
`qa-passed.json` es la última QA aprobada; `production-latest.json` guarda la
imagen anterior y la actual. Si QA falla, producción permanece sin cambios.
Si una promoción falla, el controlador intenta rollback de solo Dashboard.
No ejecutar `docker compose down -v`, `prune`, migraciones o escrituras de datos
como parte del pipeline. Un apagado o SIGKILL puede impedir rollback automático:
inspeccionar el recibo, imagen y contenedor antes de actuar.
