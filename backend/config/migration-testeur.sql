-- Compte démo testeur (mot de passe : Demo1234!)
-- Hash bcrypt généré pour 'Demo1234!'
INSERT INTO utilisateurs (nom, email, mot_de_passe, role)
VALUES ('Démo', 'demo@ekajy.fr', '$2b$10$5sxNWAr4L4XtVm5D/TXQ7upaOgH28ZwV0uNOoveS3OhDmU8VqEG3u', 'testeur')
ON CONFLICT (email) DO NOTHING;
