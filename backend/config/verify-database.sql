-- Script de vérification de la base de données EKAJY
-- Exécutez ce script pour vérifier que tout est correctement configuré

\echo '========================================='
\echo '   VÉRIFICATION BASE DE DONNÉES EKAJY'
\echo '========================================='
\echo ''

-- 1. Vérifier l'existence des tables
\echo '1. Vérification des tables...'
SELECT 
    table_name,
    CASE 
        WHEN table_name IN ('projets', 'intervenants', 'plans', 'constats', 'constat_plans', 'annotations_constat', 'annotations_plan') 
        THEN '✓ OK'
        ELSE '✗ MANQUANTE'
    END as statut
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

\echo ''
\echo '2. Vérification des colonnes de la table PROJETS...'
SELECT 
    column_name,
    data_type,
    CASE WHEN is_nullable = 'NO' THEN 'OBLIGATOIRE' ELSE 'OPTIONNEL' END as contrainte,
    column_default
FROM information_schema.columns
WHERE table_name = 'projets'
ORDER BY ordinal_position;

\echo ''
\echo '3. Vérification des colonnes de la table INTERVENANTS...'
SELECT 
    column_name,
    data_type,
    CASE WHEN is_nullable = 'NO' THEN 'OBLIGATOIRE' ELSE 'OPTIONNEL' END as contrainte
FROM information_schema.columns
WHERE table_name = 'intervenants'
ORDER BY ordinal_position;

\echo ''
\echo '4. Vérification des colonnes de la table PLANS...'
SELECT 
    column_name,
    data_type,
    CASE WHEN is_nullable = 'NO' THEN 'OBLIGATOIRE' ELSE 'OPTIONNEL' END as contrainte
FROM information_schema.columns
WHERE table_name = 'plans'
ORDER BY ordinal_position;

\echo ''
\echo '5. Vérification des index...'
SELECT 
    indexname,
    tablename,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

\echo ''
\echo '6. Vérification des foreign keys...'
SELECT
    tc.table_name AS table_enfant,
    kcu.column_name AS colonne_fk,
    ccu.table_name AS table_parent,
    ccu.column_name AS colonne_parent,
    rc.delete_rule AS on_delete
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
JOIN information_schema.referential_constraints AS rc
    ON tc.constraint_name = rc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name;

\echo ''
\echo '7. Comptage des données existantes...'
SELECT 
    'projets' as table_name, 
    COUNT(*) as nb_lignes 
FROM projets
UNION ALL
SELECT 
    'intervenants', 
    COUNT(*) 
FROM intervenants
UNION ALL
SELECT 
    'plans', 
    COUNT(*) 
FROM plans
UNION ALL
SELECT 
    'constats', 
    COUNT(*) 
FROM constats;

\echo ''
\echo '========================================='
\echo '   VÉRIFICATION TERMINÉE'
\echo '========================================='
\echo ''
\echo 'Si vous voyez toutes les tables et colonnes attendues, la base est correctement configurée !'
\echo ''
