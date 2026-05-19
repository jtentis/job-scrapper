"""
JobSpy Scraper Runner
Executes job scraping and exports results to JSON and CSV formats.
"""
from scraper import scrape_and_export

if __name__ == "__main__":
    jobs = scrape_and_export(
        site_name=["indeed"],
        search_term="(analista OR analista de dados) AND (python OR sql)",
        location="Brazil",
        results_wanted=100,
        hours_old=72,
        country_indeed="Brazil"
    )
    print(f"\nScraping complete. Found {len(jobs)} jobs.")
    print("Outputs: jobs.json, jobs.csv")