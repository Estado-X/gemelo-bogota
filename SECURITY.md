# Seguridad

## Cómo reportar un fallo

Si encuentras un fallo de seguridad, **no abras un issue público** ni lo cuentes en una discusión, porque cualquiera con acceso lo leería antes de que se arregle.

Repórtalo en privado:

- **En GitHub:** en la pestaña **Security** del repositorio, con el botón **Report a vulnerability**. Solo lo ven quienes mantienen el repositorio.
- Si no puedes usar ese botón, abre un issue que diga solo que necesitas un canal privado, sin contar el fallo, y te escribimos.

Cuéntanos qué encontraste, cómo se reproduce y qué podría pasar. Si tienes una idea de cómo arreglarlo, mejor.

**Nunca pegues un secreto** (una llave, un token, una contraseña) en un issue, en un pull request, en un comentario ni en un mensaje de commit, aunque sea para mostrar el fallo. Si encontraste uno expuesto, dinos dónde está sin copiarlo.

## Qué pasa después

Respondemos lo antes posible; todavía no prometemos un plazo fijo. Te avisamos cuando esté arreglado y, si quieres, te damos el crédito.

## Qué cubre

- El código de este repositorio: el visor, el conector «Pregúntale a Bogotá» y los scripts.
- Cualquier forma de que el gemelo muestre, guarde o cruce datos de personas. Eso también es un fallo, y lo tratamos igual.

No cubre los servicios de las entidades del Distrito de donde salen los datos. Si el fallo está en uno de ellos, repórtalo a la entidad.

## Lo que ya hace el gemelo para cuidarse

- No tiene cuentas ni guarda datos de quien lo usa.
- No necesita llaves: todo lo que consulta es público. Si algún día necesita una, irá en una variable de entorno, nunca en el código (mira `.env.example`).
- El visor no carga analítica ni mapas de terceros, y el conector solo habla con las fuentes oficiales, para leer.
- Cada archivo de toda Bogotá trae su huella SHA-256 en [`muestras/toda-bogota/LEEME.md`](muestras/toda-bogota/LEEME.md), para que cualquiera compruebe que no lo editaron a mano.
- Un revisor automático busca llaves en cada cambio que llega a GitHub y repasa todo el historial cada semana (`.github/workflows/gitleaks.yml`). Avisa después de que el cambio entró, no lo impide: si se dispara, la llave se da por filtrada y se cambia primero.
