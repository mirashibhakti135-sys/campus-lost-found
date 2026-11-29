import os
import sqlite3
from datetime import datetime
from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = os.path.join('static', 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 5 * 1024 * 1024  # 5MB max upload
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

DB_PATH = 'database.db'

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as conn:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                location TEXT NOT NULL,
                date TEXT NOT NULL,
                description TEXT,
                image_path TEXT,
                reporter_name TEXT NOT NULL,
                reporter_contact TEXT NOT NULL,
                status TEXT DEFAULT 'Open',
                created_at TEXT NOT NULL
            )
        ''')
        conn.execute('''
            CREATE TABLE IF NOT EXISTS claims (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id INTEGER NOT NULL,
                claimant_name TEXT NOT NULL,
                roll_number TEXT NOT NULL,
                contact TEXT NOT NULL,
                proof_description TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE CASCADE
            )
        ''')

init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/items', methods=['GET', 'POST'])
def items():
    conn = get_db()
    if request.method == 'POST':
        file = request.files.get('image')
        image_path = ''
        if file and file.filename:
            timestamp = datetime.now().strftime('%Y%m%d%H%M%S_')
            filename = timestamp + secure_filename(file.filename)
            save_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
            file.save(save_path)
            image_path = f'/static/uploads/{filename}'

        conn.execute('''
            INSERT INTO items (
                type, title, category, location, date, description,
                image_path, reporter_name, reporter_contact, status, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)
        ''', (
            request.form['type'],
            request.form['title'],
            request.form['category'],
            request.form['location'],
            request.form['date'],
            request.form.get('description', ''),
            image_path,
            request.form['reporter_name'],
            request.form['reporter_contact'],
            datetime.now().strftime('%Y-%m-%d %H:%M')
        ))
        conn.commit()
        return jsonify({'message': 'Item posted successfully!'}), 201

    rows = conn.execute('SELECT * FROM items ORDER BY id DESC').fetchall()
    items_list = []
    for row in rows:
        item_dict = dict(row)
        claims = conn.execute(
            'SELECT * FROM claims WHERE item_id = ? ORDER BY id DESC',
            (row['id'],)
        ).fetchall()
        item_dict['claims'] = [dict(c) for c in claims]
        items_list.append(item_dict)
    return jsonify(items_list)

@app.route('/api/claim', methods=['POST'])
def create_claim():
    data = request.json
    conn = get_db()
    conn.execute('''
        INSERT INTO claims (item_id, claimant_name, roll_number, contact, proof_description, submitted_at)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (
        data['item_id'],
        data['claimant_name'],
        data['roll_number'],
        data['contact'],
        data['proof_description'],
        datetime.now().strftime('%Y-%m-%d %H:%M')
    ))
    conn.execute("UPDATE items SET status = 'Pending' WHERE id = ?", (data['item_id'],))
    conn.commit()
    return jsonify({'message': 'Claim submitted for verification!'}), 201

@app.route('/api/items/<int:item_id>/status', methods=['PATCH'])
def update_status(item_id):
    data = request.json
    new_status = data.get('status')
    if new_status not in ['Open', 'Pending', 'Claimed']:
        return jsonify({'error': 'Invalid status'}), 400
    conn = get_db()
    conn.execute('UPDATE items SET status = ? WHERE id = ?', (new_status, item_id))
    conn.commit()
    return jsonify({'message': f'Status updated to {new_status}'})

@app.route('/api/items/<int:item_id>', methods=['DELETE'])
def delete_item(item_id):
    conn = get_db()
    conn.execute('DELETE FROM claims WHERE item_id = ?', (item_id,))
    conn.execute('DELETE FROM items WHERE id = ?', (item_id,))
    conn.commit()
    return jsonify({'message': 'Item removed'})

if __name__ == '__main__':
    app.run(debug=True)