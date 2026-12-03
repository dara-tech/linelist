import os
import sys
from pathlib import Path
import mysql.connector

if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')

env_file = Path(__file__).resolve().parent.parent / '.env'
if env_file.exists():
    with open(env_file, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                os.environ.setdefault(k.strip(), v.strip())

conn = mysql.connector.connect(
    host=os.getenv('DB_HOST', 'localhost'),
    port=int(os.getenv('DB_PORT', 3306)),
    user=os.getenv('DB_USER', 'root'),
    password=os.getenv('DB_PASSWORD', ''),
    database=os.getenv('DB_DATABASE', 'main_dbs')
)
cursor = conn.cursor(dictionary=True)

cursor.execute("SHOW TABLES")
tables = [list(r.values())[0] for r in cursor.fetchall()]
for t in tables:
    if any(k in t.lower() for k in ['educ', 'marit', 'retest', 'cma', 'hts', 'dqa']):
        print('Matched table:', t)

cursor.execute("SELECT DISTINCT education_id FROM vccts ORDER BY education_id")
print('Distinct education_id:', [r['education_id'] for r in cursor.fetchall()])

cursor.execute("SELECT DISTINCT marital_status_id FROM vccts ORDER BY marital_status_id")
print('Distinct marital_status_id:', [r['marital_status_id'] for r in cursor.fetchall()])

conn.close()
