BEGIN;

-- 1. Table des catégories
CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Table des descriptions
CREATE TABLE IF NOT EXISTS descriptions (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Table relation catégorie - description
CREATE TABLE IF NOT EXISTS categorie_descriptions (
    id SERIAL PRIMARY KEY,
    categorie_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    description_id INTEGER NOT NULL REFERENCES descriptions(id) ON DELETE CASCADE,
    ordre INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(categorie_id, description_id)
);

CREATE INDEX IF NOT EXISTS idx_cat_desc_cat ON categorie_descriptions(categorie_id);
CREATE INDEX IF NOT EXISTS idx_cat_desc_desc ON categorie_descriptions(description_id);

-- 4. Colonne statut_reception dans annotations_constat
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'annotations_constat' AND column_name = 'statut_reception'
    ) THEN
        ALTER TABLE annotations_constat ADD COLUMN statut_reception VARCHAR(20) DEFAULT 'NR';
    END IF;
END $$;

-- 5. Table relation annotation - description avec statut
CREATE TABLE IF NOT EXISTS annotation_descriptions (
    id SERIAL PRIMARY KEY,
    annotation_constat_id INTEGER NOT NULL REFERENCES annotations_constat(id) ON DELETE CASCADE,
    description_id INTEGER NOT NULL REFERENCES descriptions(id) ON DELETE CASCADE,
    statut VARCHAR(10) NOT NULL DEFAULT 'NR' CHECK (statut IN ('NR', 'RAR', 'R')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(annotation_constat_id, description_id)
);

CREATE INDEX IF NOT EXISTS idx_anno_desc_anno ON annotation_descriptions(annotation_constat_id);
CREATE INDEX IF NOT EXISTS idx_anno_desc_desc ON annotation_descriptions(description_id);

-- 6. Insertion des catégories par défaut
INSERT INTO categories (id, nom) VALUES
(1, 'Catégorie 1 - Extérieur'),
(2, 'Catégorie 2 - Intérieur'),
(3, 'Catégorie 3 - Étanchéité enterrée')
ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom;

SELECT setval('categories_id_seq', (SELECT MAX(id) FROM categories));

-- 7. Insertion des descriptions et liaisons catégorie-description
-- Catégorie 1 (Lot A)
DO $$
DECLARE
    desc_list TEXT[] := ARRAY[
        'Reception',
        'Securité : garde corps, accés',
        'Nettoyage',
        'Sol : Trou, bosse, pente',
        'Traversée de reseau: dés beton, crosse',
        'Evacuation, avaloir, trop plein',
        'JOINT DE DILATATION'
    ];
    d_nom TEXT;
    d_id INTEGER;
    pos INTEGER := 1;
BEGIN
    FOREACH d_nom IN ARRAY desc_list LOOP
        INSERT INTO descriptions (nom) VALUES (d_nom)
        ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
        RETURNING id INTO d_id;

        INSERT INTO categorie_descriptions (categorie_id, description_id, ordre)
        VALUES (1, d_id, pos)
        ON CONFLICT (categorie_id, description_id) DO UPDATE SET ordre = EXCLUDED.ordre;

        pos := pos + 1;
    END LOOP;
END $$;

-- Catégorie 2 (Lot B)
DO $$
DECLARE
    desc_list TEXT[] := ARRAY[
        'Reception',
        'Securité : accés',
        'Nettoyage',
        'Finition placo, bande et calfeutrement pied de cloison',
        'Sol : Trou, bosse, chappe, pente',
        'Equerre et mur : finition',
        'Pied huisserie : caflfeutrement',
        'Penetration:  finition sol, calfitrement pied de cloison',
        'Traversée de reseau: dés beton',
        'Siphon: reprise, tour siphon',
        'Platine de douche : finition, calfeutrement',
        'Reseau apparent'
    ];
    d_nom TEXT;
    d_id INTEGER;
    pos INTEGER := 1;
BEGIN
    FOREACH d_nom IN ARRAY desc_list LOOP
        INSERT INTO descriptions (nom) VALUES (d_nom)
        ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
        RETURNING id INTO d_id;

        INSERT INTO categorie_descriptions (categorie_id, description_id, ordre)
        VALUES (2, d_id, pos)
        ON CONFLICT (categorie_id, description_id) DO UPDATE SET ordre = EXCLUDED.ordre;

        pos := pos + 1;
    END LOOP;
END $$;

-- Catégorie 3 (Lot C)
DO $$
DECLARE
    desc_list TEXT[] := ARRAY[
        'Reception',
        'Securite: accés, securisation talus',
        'Nettoyage',
        'Traversée de reseau: crosse',
        'Joint de dilatation',
        'Semelle',
        'Mur: reprise'
    ];
    d_nom TEXT;
    d_id INTEGER;
    pos INTEGER := 1;
BEGIN
    FOREACH d_nom IN ARRAY desc_list LOOP
        INSERT INTO descriptions (nom) VALUES (d_nom)
        ON CONFLICT (nom) DO UPDATE SET nom = EXCLUDED.nom
        RETURNING id INTO d_id;

        INSERT INTO categorie_descriptions (categorie_id, description_id, ordre)
        VALUES (3, d_id, pos)
        ON CONFLICT (categorie_id, description_id) DO UPDATE SET ordre = EXCLUDED.ordre;

        pos := pos + 1;
    END LOOP;
END $$;

COMMIT;
