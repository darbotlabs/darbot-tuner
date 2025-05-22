#ifdef _WIN32
/* Needed for Windows compatibility */
#include <string.h>

int strcasecmp(const char *s1, const char *s2) {
    return _stricmp(s1, s2);
}
#endif
