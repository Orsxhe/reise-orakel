# Reise-Orakel auf Netlify + Notion

Diese Version speichert Stimmen online in Notion über eine Netlify Function.

## Notion

Die Datenbank wurde angelegt:

- Name: `Reise-Orakel Stimmen`
- Database ID: `1499cfcec28245df980bfd4e473986a6`
- Data Source ID: `370aac22-09a4-45b2-88b9-fadd4038078a`

Lege in Notion unter `https://www.notion.so/my-integrations` eine interne Integration an und kopiere den **Internal Integration Secret**. Teile anschließend die Datenbank `Reise-Orakel Stimmen` mit dieser Integration.

## Netlify

Deploye diesen Ordner bei Netlify am besten über GitHub/GitLab/Bitbucket oder mit der Netlify CLI. Ein rein statischer Drag-and-Drop-Upload reicht für normale HTML-Seiten, aber für diese Version braucht Netlify die Function unter `netlify/functions/votes.js`.

Setze danach unter `Site configuration > Environment variables`:

```text
NOTION_TOKEN=secret_xxx
NOTION_DATABASE_ID=1499cfcec28245df980bfd4e473986a6
```

Danach neu deployen.

## Nutzung

1. Öffne die Netlify-URL ohne Hash.
2. Trage finale Namen und Fragen ein.
3. Klicke `Gruppenlink`.
4. Schicke diesen Link in die Gruppe.

Die Gruppe sieht nur `Abstimmen` und `Auswertung`. Stimmen werden pro Person überschrieben, nicht doppelt gezählt.
