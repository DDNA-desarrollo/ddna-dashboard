# Despliegue del Dashboard

La guía vigente es [docs/deployment.md](../docs/deployment.md). Describe el
flujo CI → QA → promoción del mismo image ID → producción y rollback.

`deploy/host/`, `deploy/gate.py`, `deploy/send.py`, `install-controller.sh` y
`configure-github.sh` pertenecen a una propuesta histórica de GHCR que nunca
se instaló. No ejecutarlos para este Dashboard. Los workflows activos nuevos
usan `deploy/pipeline.py` en la VPS y `deploy/pipeline-client.py` en GitHub.

El acceso de administrador al repositorio aún es necesario para configurar los
entornos y secretos de GitHub y proteger `main`. Hasta entonces, la PR de la
arquitectura permanece en borrador y no hay promoción automática habilitada.
