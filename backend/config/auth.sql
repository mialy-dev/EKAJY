-- Table utilisateurs
CREATE TABLE IF NOT EXISTS utilisateurs (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    mot_de_passe TEXT NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'intervenant', -- 'editeur' | 'intervenant'
    actif BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Lien intervenants → utilisateurs
ALTER TABLE intervenants ADD COLUMN IF NOT EXISTS utilisateur_id INTEGER REFERENCES utilisateurs(id) ON DELETE SET NULL;

-- Compte éditeur par défaut (mot de passe : Admin1234!)
-- Hash bcrypt généré pour 'Admin1234!'
INSERT INTO utilisateurs (nom, email, mot_de_passe, role)
VALUES ('Administrateur', 'admin@ekajy.fr', '$2b$10$PLWxLjV/NOJWvXKLgTEA5OQ9NnPirIvdrWdUPRzM0UhqKn2BjFEqS', 'editeur')
ON CONFLICT (email) DO NOTHING;
