# Emergency-Berlin_test

## Dateianhänge bei Meldungen

Für Dateianhänge muss `supabase/migrations/20261220170000_report_attachments.sql`
auf dem Supabase-Projekt ausgeführt werden. Diese Migration ergänzt die Anhang-Metadaten
und erstellt den privaten Storage-Bucket `report-attachments`. Für Video-Links muss
zusätzlich `supabase/migrations/20261220173000_report_video_links.sql` ausgeführt werden.
Für die Erhöhung des Uploadlimits auf insgesamt 10 MB muss außerdem
`supabase/migrations/20261220174600_report_attachment_10mb.sql` ausgeführt werden.

Pro Meldung sind bis zu drei Dateien mit zusammen maximal 10 MB erlaubt: JPG,
PNG, WebP, PDF, MP4 oder WebM. Anhänge sind privat und werden im Adminbereich über
zeitlich begrenzte Links angezeigt. Für größere Videos kann ein YouTube- oder
Medal.tv-Link eingereicht werden; die Vorschau erscheint im Adminbereich. Jede
Meldung muss mindestens ein Video als Datei oder Link enthalten; Bilder allein
gelten nicht als ausreichender Beweis.
