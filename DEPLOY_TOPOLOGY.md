# Topología del Dashboard DDNA

**Verificado el 21/12/2026.** Para el procedimiento de CI, QA, promoción y
rollback, leer [docs/deployment.md](docs/deployment.md). Verificar siempre el
runtime antes de aplicar cambios: el repositorio contiene Compose y reportes
históricos que ya no reflejan la configuración activa.

## Rutas y servicios vigentes

| Servicio | URL pública | Contenedor |
| --- | --- | --- |
| WordPress | https://ddna.com.ar/ | `ddna-wordpress-app` |
| Dashboard producción | https://ddna.com.ar/observatorio/ | `ddna-observatorio-candidate` |
| Dashboard QA | https://qa.ddna.com.ar/observatorio/ | `ddna-dashboard-qa` |
| Supabase API | https://supabase.ddna.com.ar/ | `supabase-envoy` detrás de Caddy |

Caddy es `ddna-edge`. El Caddyfile activo está montado desde
`/home/deploy/ddna-infra/domain-go-live-20261013/execution/Caddyfile.domain`.
El proyecto Compose es `ddna-controlled`, con la red `ddna_frontend` compartida
por Caddy y las dos aplicaciones Dashboard. QA y producción no publican puertos
al host; Caddy enruta por nombre de servicio. El backend Supabase y sus datos
siguen siendo productivos y compartidos. QA solo tiene la anon key pública y
bloquea operaciones mutantes; consultar las limitaciones en la guía operativa.

El Dashboard productivo fue desplegado a la revisión
`c0b5ec8fbd55f4e7ededdf62d00939090ed36def` el 21/12/2026. QA ejecuta
actualmente una imagen de prueba previa al merge de la PR de infraestructura.
Los entornos y secretos de GitHub ya están configurados; el primer deploy
automático de la revisión exacta de `main` debe validarse después del merge
y antes de cualquier promoción a producción.

## Límites operativos

- Avisar a DevOps antes de promover una revisión a producción. El workflow de
  promoción exige constancia del aviso.
- No arrancar el contenedor histórico `ddna-dashboard-app-1` ni usar
  `deploy.sh`, `docker-compose.prod.yml` o `compose.production.yml`.
- No reconstruir la imagen durante una promoción: usar el image ID aprobado en
  QA. No tocar WordPress, MariaDB, Supabase ni sus volúmenes.
- No ejecutar `docker compose down -v` ni `docker image/system/volume prune`.
- Antes de cualquier cambio del edge, respaldar el Caddyfile activo y validar
  la configuración. Caddy tiene `admin off`: `caddy reload` falla; para cambios
  aprobados se reinicia solo el mismo contenedor `ddna-edge` y se valida la
  recuperación de WordPress y Dashboard.

Los archivos de octubre que mencionan el preview por IP, HTTP o GHCR son
**históricos**. La fuente operativa de la nueva arquitectura es
[docs/deployment.md](docs/deployment.md).
