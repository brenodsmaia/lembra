package br.com.lembra.security;

/** A limit against abuse was reached. Becomes a 429 response. */
public class TooManyAttemptsException extends RuntimeException {}
