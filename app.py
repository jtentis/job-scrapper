"""
Flask web server for JobSpy dashboard with REST API.
Serves a frontend dashboard and provides JSON API for job filtering, searching, and pagination.
"""
import json
import logging
from pathlib import Path
from flask import Flask, render_template, request, jsonify, send_from_directory
from datetime import datetime

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = Flask(__name__, template_folder='static', static_folder='static')
app.config['JSON_SORT_KEYS'] = False

# Global jobs data cache
JOBS_DATA = None
JOBS_METADATA = None


def load_jobs_from_json():
    """Load jobs from jobs.json file into memory."""
    global JOBS_DATA, JOBS_METADATA
    
    jobs_file = Path("jobs.json")
    if not jobs_file.exists():
        logger.warning("jobs.json not found. Run 'python run.py' first to generate data.")
        return False
    
    try:
        with open(jobs_file, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        JOBS_METADATA = {
            'timestamp': data.get('timestamp'),
            'total_jobs': data.get('total_jobs', 0)
        }
        JOBS_DATA = data.get('jobs', [])
        
        logger.info(f"Loaded {len(JOBS_DATA)} jobs from jobs.json")
        return True
    
    except Exception as e:
        logger.error(f"Error loading jobs.json: {str(e)}")
        return False


def search_jobs(jobs, query):
    """
    Filter jobs by search query.
    Searches in title, company, location, and description (preview).
    """
    if not query:
        return jobs
    
    query_lower = query.lower()
    filtered = []
    
    for job in jobs:
        title = str(job.get('title', '')).lower()
        company = str(job.get('company', '')).lower()
        location = str(job.get('location', '')).lower()
        description = str(job.get('description', '')).lower()[:500]  # Search first 500 chars
        
        if (query_lower in title or 
            query_lower in company or 
            query_lower in location or 
            query_lower in description):
            filtered.append(job)
    
    return filtered


def filter_jobs(jobs, filters):
    """Apply filters to jobs list."""
    filtered = jobs
    
    # Location filter
    if filters.get('location'):
        location = filters['location'].lower()
        filtered = [j for j in filtered 
                   if location in str(j.get('location', '')).lower()]
    
    # Job type filter
    if filters.get('job_type'):
        job_type = filters['job_type'].lower()
        filtered = [j for j in filtered 
                   if job_type in str(j.get('job_type', '')).lower()]
    
    # Remote filter
    if filters.get('is_remote'):
        filtered = [j for j in filtered if j.get('is_remote') == True]
    
    # Salary range filter
    if filters.get('min_salary'):
        try:
            min_sal = float(filters['min_salary'])
            filtered = [j for j in filtered 
                       if j.get('max_amount') and j['max_amount'] >= min_sal]
        except (ValueError, TypeError):
            pass
    
    if filters.get('max_salary'):
        try:
            max_sal = float(filters['max_salary'])
            filtered = [j for j in filtered 
                       if j.get('min_amount') and j['min_amount'] <= max_sal]
        except (ValueError, TypeError):
            pass
    
    return filtered


def sort_jobs(jobs, sort_by):
    """Sort jobs by specified criteria."""
    if sort_by == 'date_newest':
        return sorted(jobs, key=lambda x: x.get('date_posted', ''), reverse=True)
    elif sort_by == 'date_oldest':
        return sorted(jobs, key=lambda x: x.get('date_posted', ''))
    elif sort_by == 'salary_highest':
        return sorted(jobs, key=lambda x: x.get('max_amount') or 0, reverse=True)
    elif sort_by == 'salary_lowest':
        return sorted(jobs, key=lambda x: x.get('min_amount') or 0)
    else:
        return jobs


def paginate_jobs(jobs, page=1, per_page=20):
    """Paginate jobs list."""
    page = max(1, int(page) if isinstance(page, (int, str)) else 1)
    per_page = max(1, min(100, int(per_page) if isinstance(per_page, (int, str)) else 20))
    
    start_idx = (page - 1) * per_page
    end_idx = start_idx + per_page
    
    return {
        'items': jobs[start_idx:end_idx],
        'total': len(jobs),
        'page': page,
        'per_page': per_page,
        'total_pages': (len(jobs) + per_page - 1) // per_page
    }


def prepare_job_preview(job):
    """Prepare job data for list view (limited fields)."""
    description = str(job.get('description', ''))[:200]  # First 200 chars
    
    return {
        'id': job.get('id'),
        'title': job.get('title'),
        'company': job.get('company'),
        'location': job.get('location'),
        'job_type': job.get('job_type'),
        'is_remote': job.get('is_remote'),
        'date_posted': job.get('date_posted'),
        'min_amount': job.get('min_amount'),
        'max_amount': job.get('max_amount'),
        'currency': job.get('currency'),
        'interval': job.get('interval'),
        'description_preview': description + '...' if len(description) == 200 else description,
        'job_url': job.get('job_url')
    }


# ============================================================================
# API ENDPOINTS
# ============================================================================

@app.route('/api/jobs', methods=['GET'])
def get_jobs():
    """
    Get paginated and filtered jobs list.
    
    Query parameters:
        - search: Search query (title, company, location)
        - location: Filter by location
        - job_type: Filter by job type
        - is_remote: Filter for remote jobs (1/true)
        - min_salary: Minimum salary filter
        - max_salary: Maximum salary filter
        - sort: Sort order (date_newest, date_oldest, salary_highest, salary_lowest)
        - page: Page number (default 1)
        - per_page: Results per page (default 20, max 100)
    """
    if JOBS_DATA is None:
        return jsonify({'error': 'Jobs data not loaded. Run scraper first.'}), 503
    
    try:
        # Get query parameters
        search_query = request.args.get('search', '').strip()
        sort_by = request.args.get('sort', 'date_newest')
        page = request.args.get('page', 1)
        per_page = request.args.get('per_page', 20)
        
        # Build filters dict
        filters = {
            'location': request.args.get('location', ''),
            'job_type': request.args.get('job_type', ''),
            'is_remote': request.args.get('is_remote') in ['1', 'true', 'True'],
            'min_salary': request.args.get('min_salary'),
            'max_salary': request.args.get('max_salary')
        }
        
        # Apply search
        results = search_jobs(JOBS_DATA, search_query)
        
        # Apply filters
        results = filter_jobs(results, filters)
        
        # Apply sort
        results = sort_jobs(results, sort_by)
        
        # Apply pagination
        paginated = paginate_jobs(results, page, per_page)
        
        # Prepare response with previews
        jobs_preview = [prepare_job_preview(job) for job in paginated['items']]
        
        return jsonify({
            'success': True,
            'total': paginated['total'],
            'page': paginated['page'],
            'per_page': paginated['per_page'],
            'total_pages': paginated['total_pages'],
            'jobs': jobs_preview
        })
    
    except Exception as e:
        logger.error(f"Error in /api/jobs: {str(e)}")
        return jsonify({'error': str(e)}), 400


@app.route('/api/jobs/<job_id>', methods=['GET'])
def get_job_detail(job_id):
    """Get full details for a specific job."""
    if JOBS_DATA is None:
        return jsonify({'error': 'Jobs data not loaded. Run scraper first.'}), 503
    
    try:
        # Find job by ID (ID can be string or int)
        job = next((j for j in JOBS_DATA if str(j.get('id')) == str(job_id)), None)
        
        if not job:
            return jsonify({'error': 'Job not found'}), 404
        
        return jsonify({
            'success': True,
            'job': job
        })
    
    except Exception as e:
        logger.error(f"Error in /api/jobs/<id>: {str(e)}")
        return jsonify({'error': str(e)}), 400


@app.route('/api/metadata', methods=['GET'])
def get_metadata():
    """Get metadata about the jobs dataset."""
    if JOBS_METADATA is None:
        return jsonify({
            'timestamp': None,
            'total_jobs': 0
        })
    
    return jsonify(JOBS_METADATA)


# ============================================================================
# FRONTEND ROUTES
# ============================================================================

@app.route('/')
def index():
    """Serve the main dashboard page."""
    return send_from_directory('static', 'index.html')


@app.route('/static/<path:path>')
def serve_static(path):
    """Serve static files (CSS, JS)."""
    return send_from_directory('static', path)


# ============================================================================
# ERROR HANDLERS
# ============================================================================

@app.errorhandler(404)
def not_found(error):
    return jsonify({'error': 'Not found'}), 404


@app.errorhandler(500)
def internal_error(error):
    logger.error(f"Internal server error: {str(error)}")
    return jsonify({'error': 'Internal server error'}), 500


# ============================================================================
# INITIALIZATION
# ============================================================================

if __name__ == '__main__':
    logger.info("Initializing Flask app...")
    
    if load_jobs_from_json():
        logger.info(f"Loaded {len(JOBS_DATA)} jobs successfully")
    else:
        logger.warning("Starting server without jobs data. Please run 'python run.py' first.")
    
    logger.info("Starting Flask development server on http://localhost:5000")
    app.run(debug=True, host='localhost', port=5000)
