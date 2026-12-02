use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Debug, Default, Clone)]
pub struct ExtractionJobRegistry {
    jobs: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

impl ExtractionJobRegistry {
    pub fn register(&self, job_id: &str) -> Arc<AtomicBool> {
        let cancel_flag = Arc::new(AtomicBool::new(false));
        if let Ok(mut guard) = self.jobs.lock() {
            guard.insert(job_id.to_string(), Arc::clone(&cancel_flag));
        }
        cancel_flag
    }

    pub fn cancel(&self, job_id: &str) -> bool {
        if let Ok(guard) = self.jobs.lock() {
            if let Some(flag) = guard.get(job_id) {
                flag.store(true, Ordering::SeqCst);
                return true;
            }
        }
        false
    }

    pub fn unregister(&self, job_id: &str) {
        if let Ok(mut guard) = self.jobs.lock() {
            guard.remove(job_id);
        }
    }

    pub fn cancel_all(&self) {
        if let Ok(guard) = self.jobs.lock() {
            for flag in guard.values() {
                flag.store(true, Ordering::SeqCst);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registers_cancels_and_unregisters_jobs() {
        let registry = ExtractionJobRegistry::default();
        let flag = registry.register("job-1");
        assert!(!flag.load(Ordering::SeqCst));

        assert!(registry.cancel("job-1"));
        assert!(flag.load(Ordering::SeqCst));

        registry.unregister("job-1");
        assert!(!registry.cancel("job-1"));
    }
}
