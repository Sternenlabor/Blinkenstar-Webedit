<?php
// An error the endpoint answers with its message and HTTP status.
class ApiException extends Exception
{
    public $status;

    public function __construct($message, $status = 400)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}
