import csv
import json
import logging
from datetime import datetime
from pathlib import Path
from jobspy import scrape_jobs
import pandas as pd

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def scrape_and_export(
    site_name=None,
    search_term=None,
    location=None,
    results_wanted=10,
    hours_old=None,
    country_indeed=None,
    google_search_term=None,
    job_type=None,
    is_remote=False,
    distance=None,
    easy_apply=False,
    proxies=None,
    user_agent=None,
    description_format="markdown",
    offset=None,
    verbose=2,
    linkedin_fetch_description=False,
    linkedin_company_ids=None,
    enforce_annual_salary=False,
    ca_cert=None,
    output_dir=".",
):
    """
    Scrape jobs from job boards and export to JSON and CSV formats.
    
    Args:
        site_name: List or string of job board names to scrape
        search_term: Job title or keyword to search for
        location: Job location
        results_wanted: Number of results per site
        hours_old: Filter jobs by hours since posting
        country_indeed: Country for Indeed/Glassdoor
        ... (all standard jobspy parameters)
        output_dir: Directory to save output files
    
    Returns:
        DataFrame: The scraped jobs dataframe
    """
    try:
        logger.info(f"Starting job scrape...")
        logger.info(f"Parameters: site_name={site_name}, search_term={search_term}, "
                   f"location={location}, results_wanted={results_wanted}")
        
        # Build kwargs dict with only non-None values for proper validation
        scrape_kwargs = {
            'site_name': site_name,
            'search_term': search_term,
            'location': location,
            'results_wanted': results_wanted,
            'verbose': verbose,
        }
        
        # Add optional parameters only if they are not None
        if hours_old is not None:
            scrape_kwargs['hours_old'] = hours_old
        if country_indeed is not None:
            scrape_kwargs['country_indeed'] = country_indeed
        if google_search_term is not None:
            scrape_kwargs['google_search_term'] = google_search_term
        if job_type is not None:
            scrape_kwargs['job_type'] = job_type
        if is_remote:
            scrape_kwargs['is_remote'] = is_remote
        if distance is not None:
            scrape_kwargs['distance'] = distance
        if easy_apply:
            scrape_kwargs['easy_apply'] = easy_apply
        if proxies is not None:
            scrape_kwargs['proxies'] = proxies
        if user_agent is not None:
            scrape_kwargs['user_agent'] = user_agent
        if description_format is not None:
            scrape_kwargs['description_format'] = description_format
        if offset is not None:
            scrape_kwargs['offset'] = offset
        if linkedin_fetch_description:
            scrape_kwargs['linkedin_fetch_description'] = linkedin_fetch_description
        if linkedin_company_ids is not None:
            scrape_kwargs['linkedin_company_ids'] = linkedin_company_ids
        if enforce_annual_salary:
            scrape_kwargs['enforce_annual_salary'] = enforce_annual_salary
        if ca_cert is not None:
            scrape_kwargs['ca_cert'] = ca_cert
        
        # Perform scraping
        jobs_df = scrape_jobs(**scrape_kwargs)
        
        logger.info(f"Found {len(jobs_df)} jobs")
        
        # Ensure output directory exists
        Path(output_dir).mkdir(parents=True, exist_ok=True)
        
        # Export to CSV
        csv_path = Path(output_dir) / "jobs.csv"
        jobs_df.to_csv(csv_path, quoting=csv.QUOTE_NONNUMERIC, escapechar="\\", index=False)
        logger.info(f"Exported CSV to {csv_path}")
        
        # Export to JSON
        json_path = Path(output_dir) / "jobs.json"
        jobs_json = json.loads(jobs_df.to_json(orient='records', date_format='iso'))
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(
                {
                    'timestamp': datetime.now().isoformat(),
                    'total_jobs': len(jobs_df),
                    'jobs': jobs_json
                },
                f,
                indent=2,
                ensure_ascii=False
            )
        logger.info(f"Exported JSON to {json_path}")
        
        return jobs_df
    
    except Exception as e:
        logger.error(f"Error during scraping: {str(e)}", exc_info=True)
        raise


if __name__ == "__main__":
    # Default scraping parameters for Brazil
    jobs = scrape_and_export(
        site_name=["indeed"],
        search_term="desenvolvedor brasil python",
        location="Brasil",
        results_wanted=10,
        hours_old=48,
        country_indeed="Brazil"
    )
