#!/usr/bin/env python3
"""Build all UI layers: python build.py [regex ...]"""
import sys, lib, p_retro
J = p_retro.jobs()
try:
    import p_feed; J += p_feed.jobs()
except ImportError: pass
try:
    import p_chaos; J += p_chaos.jobs()
except ImportError: pass
try:
    import p_ss; J += p_ss.jobs()
except ImportError: pass
try:
    import p_lock; J += p_lock.jobs()
except ImportError: pass
try:
    import p_app; J += p_app.jobs()
except ImportError: pass
lib.run(J, sys.argv[1:] or None)
