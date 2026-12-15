-- The Aleph lesson audio manifest (aleph/manifest.json: text -> voice -> clip url + word timings)
-- lives next to the clips in the public audio bucket, which only allowed mp3 until now.
update storage.buckets
set allowed_mime_types = array['audio/mpeg', 'application/json']
where id = 'audio';
