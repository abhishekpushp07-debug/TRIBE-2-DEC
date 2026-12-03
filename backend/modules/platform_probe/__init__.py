"""platform_probe: Tribe 3 runtime and provider capability probes (removable; decision 0004).

Everything here writes only to throwaway `tribe_probe_*` databases and the `tribe-probe/<run-id>/` storage
prefix. HTTP routes are inert without a single-use probe token (REQ-22).
"""
