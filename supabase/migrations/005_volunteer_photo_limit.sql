-- Only adjust the bucket upload-size metadata; preserve visibility, MIME constraints, and policies.
update storage.buckets
set file_size_limit = 5242880
where id in ('volunteer-photos', 'volunteer-registration-private');
