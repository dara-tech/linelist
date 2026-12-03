import os
import paramiko

SERVER_IP = os.getenv("SERVER_IP", "192.168.1.46")
USERNAME = os.getenv("SERVER_USER", "nchadsadmin")
PASSWORD = os.getenv("SERVER_PASSWORD", "")

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(SERVER_IP, port=22, username=USERNAME, password=PASSWORD, timeout=10)

cmds = [
    'ps -fp 31494',
    'curl -sI http://localhost:80',
    'curl -sI http://localhost:3000',
    'cat /etc/os-release',
    'node -v; npm -v',
    f'echo {PASSWORD} | sudo -S systemctl list-units --type=service --state=running | grep -E "apache|http|node|vcct"'
]

for cmd in cmds:
    print('=' * 40)
    print('CMD:', cmd)
    stdin, stdout, stderr = ssh.exec_command(cmd)
    print(stdout.read().decode())
    err = stderr.read().decode()
    if err and 'password' not in err.lower():
        print('ERR:', err)

ssh.close()

