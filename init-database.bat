@echo off
echo ========================================
echo   INITIALISATION BASE DE DONNEES EKAJY
echo ========================================
echo.

echo Assurez-vous que PostgreSQL est bien demarre !
echo.
pause

echo.
echo Creation de la base de donnees ekajy...
psql -U postgres -c "DROP DATABASE IF EXISTS ekajy;"
psql -U postgres -c "CREATE DATABASE ekajy;"

echo.
echo Execution du schema SQL...
psql -U postgres -d ekajy -f backend\config\schema.sql

echo.
echo ========================================
echo   INITIALISATION TERMINEE !
echo ========================================
echo.
echo La base de donnees 'ekajy' a ete creee avec succes.
echo Vous pouvez maintenant lancer l'application avec : npm run dev
echo.
pause
