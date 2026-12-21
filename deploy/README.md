# Despliegue del Dashboard

La guía vigente es [docs/deployment.md](../docs/deployment.md). Describe el
flujo CI → QA → promoción del mismo image ID → producción y rollback.

`deploy/host/`, `deploy/gate.py`, `deploy/send.py`, `install-controller.sh` y
`configure-github.sh` pertenecen a una propuesta histórica de GHCR que nunca
se instaló. No ejecutarlos para este Dashboard. Los workflows activos nuevos
usan `deploy/pipeline.py` en la VPS y `deploy/pipeline-client.py` en GitHub.

Los entornos y secretos están configurados en
`DDNA-desarrollo/ddna-dashboard`. Verificar los checks de la PR y el primer
deploy automático a QA antes de promover a producción.
