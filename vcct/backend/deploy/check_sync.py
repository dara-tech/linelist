import os
import paramiko

SERVER_IP = os.getenv("SERVER_IP", "192.168.1.46")
USERNAME = os.getenv("SERVER_USER", "nchadsadmin")
PASSWORD = os.getenv("SERVER_PASSWORD", "")

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(SERVER_IP, port=22, username=USERNAME, password=PASSWORD, timeout=10)

cmds = [
    f"echo {PASSWORD} | sudo -S git config --system --add safe.directory '*'",
    f"echo {PASSWORD} | sudo -S systemctl restart vcct-git-sync.service",
    "systemctl status vcct-git-sync.service --no-pager",
    "systemctl status vcct-frontend.service --no-pager",
    "systemctl status vcct-backend.service --no-pager",
]

for cmd in cmds:
    print("=" * 40)
    print("RUN:", cmd)
    stdin, stdout, stderr = ssh.exec_command(cmd)
    print(stdout.read().decode())
    err = stderr.read().decode()
    if err and "password" not in err.lower():
        print("ERR:", err)

ssh.close()

