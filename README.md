# Emergency-Berlin_test

## Dateianhänge bei Meldungen

Vor der ersten Meldung mit Anhang muss `supabase/migrations/20261220170000_report_attachments.sql`
auf dem Supabase-Projekt ausgeführt werden. Die Migration ergänzt die Anhang-Metadaten
und erstellt den privaten Storage-Bucket `report-attachments`.

Pro Meldung sind bis zu drei Dateien mit jeweils maximal 5 MB erlaubt: JPG, PNG,
WebP, PDF, MP4 oder WebM. Anhänge sind privat und werden im Adminbereich über
zeitlich begrenzte Links angezeigt.
