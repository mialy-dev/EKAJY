-- Contrainte UNIQUE sur email des entreprises
-- En cas de doublons existants : on garde le plus ancien (created_at le plus petit), on supprime les autres
DELETE FROM entreprises
WHERE id IN (
  SELECT id FROM (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at ASC) AS rn
    FROM entreprises
    WHERE email IS NOT NULL
  ) t
  WHERE rn > 1
);

ALTER TABLE entreprises ADD CONSTRAINT entreprises_email_unique UNIQUE (email);
