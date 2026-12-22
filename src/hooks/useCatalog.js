import { useQuery } from '@tanstack/react-query';
import {
  fetchPublishedCategories,
  fetchPublishedCourses,
  fetchCourseBySlug,
  fetchModulesByCourse,
  fetchModuleBySlugs,
  fetchPublishedTests,
  fetchTestById,
  fetchPublicPlatformSettings,
  fetchFreePracticeTest,
} from '@/services/catalogService';

export function useCategories() {
  return useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: fetchPublishedCategories,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCourses() {
  return useQuery({
    queryKey: ['catalog', 'courses'],
    queryFn: fetchPublishedCourses,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCourseBySlug(slug) {
  return useQuery({
    queryKey: ['catalog', 'course', slug],
    queryFn: () => fetchCourseBySlug(slug),
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCourseModules(courseId) {
  return useQuery({
    queryKey: ['catalog', 'modules', courseId],
    queryFn: () => fetchModulesByCourse(courseId),
    enabled: Boolean(courseId),
    staleTime: 5 * 60 * 1000,
  });
}

export function useModuleBySlugs(courseSlug, moduleSlug) {
  return useQuery({
    queryKey: ['catalog', 'module', courseSlug, moduleSlug],
    queryFn: () => fetchModuleBySlugs(courseSlug, moduleSlug),
    enabled: Boolean(courseSlug && moduleSlug),
    staleTime: 5 * 60 * 1000,
  });
}

export function useTests(filters = {}) {
  return useQuery({
    queryKey: ['catalog', 'tests', filters],
    queryFn: () => fetchPublishedTests(filters),
    staleTime: 3 * 60 * 1000,
  });
}

export function useTestById(testId) {
  return useQuery({
    queryKey: ['catalog', 'test', testId],
    queryFn: () => fetchTestById(testId),
    enabled: Boolean(testId),
    staleTime: 3 * 60 * 1000,
  });
}

export function usePlatformSettings() {
  return useQuery({
    queryKey: ['catalog', 'platformSettings'],
    queryFn: fetchPublicPlatformSettings,
    staleTime: 10 * 60 * 1000,
  });
}

export function useFreePracticeTest(course) {
  return useQuery({
    queryKey: ['catalog', 'freePracticeTest', course?.id || null, course?.freeTestFile || null],
    queryFn: () => fetchFreePracticeTest(course),
    enabled: Boolean(course?.id),
    staleTime: 5 * 60 * 1000,
  });
}
