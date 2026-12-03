@echo off
netsh advfirewall firewall add rule name="Vite 5173" dir=in action=allow protocol=TCP localport=5173
netsh advfirewall firewall add rule name="Backend 5000" dir=in action=allow protocol=TCP localport=5000
echo Ports ouverts !
pause
